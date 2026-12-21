use remoq_proto::{A11yNode, Rect, MAX_REDACT_RECTS};

/// Default applications automatically blacked out from outbound frames.
pub const DEFAULT_DENYLIST_APPS: &[&str] = &[
    "1password",
    "bitwarden",
    "keepass",
    "keepassxc",
    "lastpass",
    "dashlane",
    "keychain access",
    "windows security",
    "credential manager",
    "proton pass",
    "apple passwords",
];

/// Mask color (opaque deep obsidian #09090B) painted over sensitive regions before encoding.
pub const MASK_RGBA: [u8; 4] = [0x09, 0x09, 0x0B, 0xFF];

/// Configuration for the pre-encode privacy redactor.
#[derive(Debug, Clone)]
pub struct RedactionPolicy {
    pub mask_passwords: bool,
    pub denylist_apps: Vec<String>,
    /// Extra pixel padding around detected password fields to prevent anti-aliased edge leaks.
    pub padding_px: u32,
}

impl Default for RedactionPolicy {
    fn default() -> Self {
        Self {
            mask_passwords: true,
            denylist_apps: DEFAULT_DENYLIST_APPS.iter().map(|s| s.to_string()).collect(),
            padding_px: 4,
        }
    }
}

impl RedactionPolicy {
    pub fn is_denied_app(&self, app_name: &str) -> bool {
        let lower = app_name.to_ascii_lowercase();
        self.denylist_apps.iter().any(|entry| lower.contains(&entry.to_ascii_lowercase()))
    }

    /// Compute clamped pixel rectangles that must be masked before encoding.
    pub fn compute_mask_rects(
        &self,
        nodes: &[A11yNode],
        frame_width: u32,
        frame_height: u32,
    ) -> Vec<Rect> {
        let mut rects = Vec::new();
        for node in nodes {
            let should_mask = (self.mask_passwords && node.is_password)
                || self.is_denied_app(&node.app_name)
                || node.role.to_ascii_lowercase().contains("password")
                || node.role.to_ascii_lowercase().contains("securetext");

            if !should_mask {
                continue;
            }

            let pad = self.padding_px;
            let x0 = node.bounds.x.saturating_sub(pad).min(frame_width);
            let y0 = node.bounds.y.saturating_sub(pad).min(frame_height);
            let x1 = node
                .bounds
                .x
                .saturating_add(node.bounds.width)
                .saturating_add(pad)
                .min(frame_width);
            let y1 = node
                .bounds
                .y
                .saturating_add(node.bounds.height)
                .saturating_add(pad)
                .min(frame_height);

            if x1 > x0 && y1 > y0 {
                rects.push(Rect {
                    x: x0,
                    y: y0,
                    width: x1 - x0,
                    height: y1 - y0,
                });
            }
            if rects.len() >= MAX_REDACT_RECTS {
                break;
            }
        }
        rects
    }

    /// Apply opaque masking rectangles directly to an RGBA frame buffer in-place.
    /// Returns total pixels masked. Safe against overflow and out-of-bounds slices.
    pub fn apply_masks_rgba(
        frame: &mut [u8],
        frame_width: u32,
        frame_height: u32,
        rects: &[Rect],
    ) -> u64 {
        let expected_len = match (frame_width as usize)
            .checked_mul(frame_height as usize)
            .and_then(|px| px.checked_mul(4))
        {
            Some(n) => n,
            None => return 0,
        };
        if frame.len() < expected_len {
            return 0;
        }

        let mut masked_pixels: u64 = 0;
        let stride = (frame_width as usize) * 4;

        for rect in rects {
            let x0 = rect.x.min(frame_width) as usize;
            let y0 = rect.y.min(frame_height) as usize;
            let x1 = rect.x.saturating_add(rect.width).min(frame_width) as usize;
            let y1 = rect.y.saturating_add(rect.height).min(frame_height) as usize;

            for y in y0..y1 {
                let row_start = y * stride;
                for x in x0..x1 {
                    let i = row_start + x * 4;
                    frame[i..i + 4].copy_from_slice(&MASK_RGBA);
                    masked_pixels += 1;
                }
            }
        }
        masked_pixels
    }

    /// Sanitize accessibility nodes before exposing them to an AI agent.
    /// Strips names/values from password fields and denied apps so secrets never leak as text.
    pub fn sanitize_a11y_nodes(&self, nodes: &[A11yNode]) -> Vec<A11yNode> {
        nodes
            .iter()
            .map(|n| {
                let denied = self.is_denied_app(&n.app_name);
                let secret = self.mask_passwords && n.is_password;
                if denied || secret {
                    A11yNode {
                        role: n.role.clone(),
                        name: "[REDACTED]".to_string(),
                        bounds: n.bounds,
                        is_password: true,
                        app_name: if denied { "[PRIVATE APP]".to_string() } else { n.app_name.clone() },
                    }
                } else {
                    n.clone()
                }
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_password_pixels_completely() {
        let width = 40u32;
        let height = 20u32;
        let mut buf = vec![0xFFu8; (width * height * 4) as usize];
        let policy = RedactionPolicy::default();
        let nodes = vec![A11yNode {
            role: "textbox".into(),
            name: "super-secret-password".into(),
            bounds: Rect { x: 10, y: 5, width: 10, height: 6 },
            is_password: true,
            app_name: "Browser".into(),
        }];

        let rects = policy.compute_mask_rects(&nodes, width, height);
        assert_eq!(rects.len(), 1);
        let masked = RedactionPolicy::apply_masks_rgba(&mut buf, width, height, &rects);
        assert!(masked >= 10 * 6);

        // Verify center password pixel is 100% masked.
        let idx = ((7 * width + 14) * 4) as usize;
        assert_eq!(&buf[idx..idx + 4], &MASK_RGBA);

        // Verify sanitized node strips secret name.
        let sanitized = policy.sanitize_a11y_nodes(&nodes);
        assert_eq!(sanitized[0].name, "[REDACTED]");
    }

    #[test]
    fn masks_denylisted_password_manager() {
        let policy = RedactionPolicy::default();
        assert!(policy.is_denied_app("1Password 8"));
        assert!(policy.is_denied_app("Bitwarden Desktop"));
        assert!(!policy.is_denied_app("Blender"));
    }

    #[test]
    fn handles_overflow_and_short_buffer_safely() {
        let mut tiny = vec![0u8; 8];
        let rect = Rect { x: u32::MAX, y: u32::MAX, width: 100, height: 100 };
        assert_eq!(RedactionPolicy::apply_masks_rgba(&mut tiny, 100, 100, &[rect]), 0);
    }
}
