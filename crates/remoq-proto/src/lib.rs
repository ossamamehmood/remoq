use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Maximum permitted serialized control message size (1 MiB) to prevent OOM DoS.
pub const MAX_CONTROL_FRAME_BYTES: usize = 1024 * 1024;

/// Maximum permitted caller label length in characters.
pub const MAX_LABEL_LEN: usize = 64;

/// Maximum permitted text payload length for a single keyboard type event.
pub const MAX_TYPE_TEXT_LEN: usize = 4096;

/// Maximum permitted number of redaction rectangles in a single frame update.
pub const MAX_REDACT_RECTS: usize = 128;

/// Maximum allowed coordinate magnitude (supports up to 16K virtual desktop span).
pub const MAX_COORD: i32 = 16_384;

#[derive(Debug, Error)]
pub enum ProtoError {
    #[error("control frame exceeds max size ({0} > {MAX_CONTROL_FRAME_BYTES})")]
    FrameTooLarge(usize),
    #[error("invalid pairing ID format (expected 9 digits, e.g. 741-902-518)")]
    InvalidPairingId,
    #[error("label exceeds max length ({MAX_LABEL_LEN}) or contains control characters")]
    InvalidLabel,
    #[error("text payload exceeds max length ({MAX_TYPE_TEXT_LEN})")]
    TextTooLong,
    #[error("coordinate ({x}, {y}) outside allowed range")]
    InvalidCoordinate { x: i32, y: i32 },
    #[error("serialization error: {0}")]
    Serde(#[from] serde_json::Error),
}

/// Operating mode selected at download/launch time.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SessionMode {
    /// Friend-to-friend / IT support desktop sharing.
    Human,
    /// External AI agent connecting remotely with zero local agent install.
    Agent,
}

impl SessionMode {
    pub fn default_permissions(self) -> PermissionScopes {
        match self {
            SessionMode::Human => PermissionScopes {
                view_screen: true,
                input_control: true,
                password_redaction: true,
                clipboard_sync: true,
                file_transfer: false,
                a11y_tree: false,
            },
            SessionMode::Agent => PermissionScopes {
                view_screen: true,
                input_control: true,
                password_redaction: true,
                // Strict anti-exfiltration defaults for all AI agents:
                clipboard_sync: false,
                file_transfer: false,
                a11y_tree: true,
            },
        }
    }
}

/// Granular capability flags enforced at the host daemon boundary.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct PermissionScopes {
    pub view_screen: bool,
    pub input_control: bool,
    pub password_redaction: bool,
    pub clipboard_sync: bool,
    pub file_transfer: bool,
    pub a11y_tree: bool,
}

/// Emergency pause hotkey behavior.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum PauseHotkeyMode {
    /// Double-tap Esc within 450 ms (safe inside editors/games/dialogs).
    #[default]
    DoubleEsc,
    /// Single Esc tap for instant panic-pause.
    SingleEsc,
}

/// Session lifecycle state surfaced on the always-on-top Top HUD Bar.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SessionState {
    Idle,
    Pairing,
    AwaitingApproval,
    Live,
    Paused,
    Reconnecting,
    Terminated,
}

/// 2D rectangle in host logical/pixel coordinates.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rect {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

/// Incoming pairing request displayed in the unspoofable Approve/Reject popup.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConnectionRequest {
    pub session_id: String,
    pub target_id: String,
    pub caller_label: String,
    pub caller_fingerprint: String,
    pub mode: SessionMode,
    pub requested_scopes: PermissionScopes,
    pub timestamp_ms: u64,
}

/// User decision from the Approve / Reject modal.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ApprovalDecision {
    pub session_id: String,
    pub approved: bool,
    pub granted_scopes: PermissionScopes,
    /// Optional expiry in seconds (None = until user explicitly clicks Stop / ×).
    pub ttl_seconds: Option<u64>,
    pub pause_hotkey: PauseHotkeyMode,
}

/// Mouse button enum for remote input events.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MouseButton {
    Left,
    Right,
    Middle,
}

/// Remote input command validated before injection.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum InputEvent {
    Move { x: i32, y: i32 },
    Click { x: i32, y: i32, button: MouseButton, double: bool },
    Drag { from_x: i32, from_y: i32, to_x: i32, to_y: i32, button: MouseButton },
    Scroll { delta_x: i32, delta_y: i32 },
    Type { text: String },
    Key { combo: String },
}

impl InputEvent {
    pub fn validate(&self) -> Result<(), ProtoError> {
        let check_xy = |x: i32, y: i32| -> Result<(), ProtoError> {
            if !(-MAX_COORD..=MAX_COORD).contains(&x) || !(-MAX_COORD..=MAX_COORD).contains(&y) {
                return Err(ProtoError::InvalidCoordinate { x, y });
            }
            Ok(())
        };
        match self {
            InputEvent::Move { x, y } | InputEvent::Click { x, y, .. } => check_xy(*x, *y),
            InputEvent::Drag { from_x, from_y, to_x, to_y, .. } => {
                check_xy(*from_x, *from_y)?;
                check_xy(*to_x, *to_y)
            }
            InputEvent::Scroll { delta_x, delta_y } => check_xy(*delta_x, *delta_y),
            InputEvent::Type { text } => {
                if text.len() > MAX_TYPE_TEXT_LEN {
                    return Err(ProtoError::TextTooLong);
                }
                Ok(())
            }
            InputEvent::Key { combo } => {
                if combo.is_empty() || combo.len() > 64 || combo.chars().any(|c| c.is_control()) {
                    return Err(ProtoError::InvalidLabel);
                }
                Ok(())
            }
        }
    }
}

/// Semantic Accessibility Tree node sent to AI agents alongside vision frames.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct A11yNode {
    pub role: String,
    pub name: String,
    pub bounds: Rect,
    pub is_password: bool,
    pub app_name: String,
}

/// Validate and normalize a 9-digit pairing ID (accepts `741-902-518` or `741902518`).
pub fn normalize_pairing_id(raw: &str) -> Result<String, ProtoError> {
    let digits: String = raw
        .chars()
        .filter(|c| !matches!(c, '-' | ' '))
        .collect();
    if digits.len() != 9 || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return Err(ProtoError::InvalidPairingId);
    }
    Ok(format!("{}-{}-{}", &digits[0..3], &digits[3..6], &digits[6..9]))
}

/// Sanitize a caller display label (reject control chars & oversized strings).
pub fn validate_label(label: &str) -> Result<String, ProtoError> {
    let trimmed = label.trim();
    if trimmed.is_empty()
        || trimmed.chars().count() > MAX_LABEL_LEN
        || trimmed.chars().any(|c| c.is_control())
    {
        return Err(ProtoError::InvalidLabel);
    }
    Ok(trimmed.to_string())
}

/// Control envelope transported over reliable QUIC stream.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ControlMessage {
    ConnectRequest(ConnectionRequest),
    ApprovalDecision(ApprovalDecision),
    StateUpdate { state: SessionState, reason: String },
    Input(InputEvent),
    ClipboardWrite { text: String },
    FileTransferRequest { filename: String, bytes: u64 },
    Ping { nonce: u64 },
    Pong { nonce: u64 },
}

/// Reject oversized clipboard payloads and path-traversal filenames.
pub fn validate_filename(name: &str) -> Result<String, ProtoError> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.len() > 255
        || trimmed.contains("..")
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.chars().any(|c| c.is_control())
    {
        return Err(ProtoError::InvalidLabel);
    }
    Ok(trimmed.to_string())
}

/// Serialize a control message with strict upper-bound check.
pub fn encode_control(msg: &ControlMessage) -> Result<Vec<u8>, ProtoError> {
    let bytes = serde_json::to_vec(msg)?;
    if bytes.len() > MAX_CONTROL_FRAME_BYTES {
        return Err(ProtoError::FrameTooLarge(bytes.len()));
    }
    Ok(bytes)
}

/// Deserialize a control message rejecting oversized payloads before parsing.
pub fn decode_control(bytes: &[u8]) -> Result<ControlMessage, ProtoError> {
    if bytes.len() > MAX_CONTROL_FRAME_BYTES {
        return Err(ProtoError::FrameTooLarge(bytes.len()));
    }
    let msg: ControlMessage = serde_json::from_slice(bytes)?;
    Ok(msg)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_pairing_ids() {
        assert_eq!(normalize_pairing_id("741902518").unwrap(), "741-902-518");
        assert_eq!(normalize_pairing_id("741-902-518").unwrap(), "741-902-518");
        assert_eq!(normalize_pairing_id("741 902 518").unwrap(), "741-902-518");
        assert!(normalize_pairing_id("12345").is_err());
        assert!(normalize_pairing_id("741-902-abc").is_err());
        assert!(normalize_pairing_id("741-902-5189").is_err());
    }

    #[test]
    fn agent_defaults_block_exfiltration() {
        let perms = SessionMode::Agent.default_permissions();
        assert!(perms.view_screen);
        assert!(perms.input_control);
        assert!(perms.password_redaction);
        assert!(!perms.clipboard_sync);
        assert!(!perms.file_transfer);
    }

    #[test]
    fn rejects_oversized_frame_before_parse() {
        let huge = vec![b'a'; MAX_CONTROL_FRAME_BYTES + 1];
        assert!(matches!(decode_control(&huge), Err(ProtoError::FrameTooLarge(_))));
    }

    #[test]
    fn validates_label_rejects_control_chars() {
        assert!(validate_label("Muse\x07Agent").is_err());
        assert!(validate_label("").is_err());
        assert_eq!(validate_label("  Claude Duet  ").unwrap(), "Claude Duet");
    }

    #[test]
    fn validates_input_coordinates() {
        let ok = InputEvent::Click { x: 100, y: 200, button: MouseButton::Left, double: false };
        assert!(ok.validate().is_ok());
        let bad = InputEvent::Click { x: 999_999, y: 0, button: MouseButton::Left, double: false };
        assert!(bad.validate().is_err());
    }
}
