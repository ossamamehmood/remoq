use ed25519_dalek::{SigningKey, VerifyingKey};
use rand::{RngCore, rngs::OsRng};
use remoq_proto::{
    ApprovalDecision, ConnectionRequest, InputEvent, PauseHotkeyMode, PermissionScopes, ProtoError,
    SessionMode, SessionState, normalize_pairing_id, validate_label,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use thiserror::Error;

/// Maximum backoff delay for 24/7 auto-reconnect loop (5 seconds).
pub const MAX_RECONNECT_BACKOFF_MS: u64 = 5_000;

/// Double-tap Esc window in milliseconds.
pub const DOUBLE_ESC_WINDOW_MS: u64 = 450;

/// Maximum in-memory audit log entries (bounded ring buffer for flat RAM over weeks).
pub const MAX_AUDIT_ENTRIES: usize = 2_048;

#[derive(Debug, Error)]
pub enum DaemonError {
    #[error("protocol error: {0}")]
    Proto(#[from] ProtoError),
    #[error("session is not active (current state: {0:?})")]
    SessionNotLive(SessionState),
    #[error("permission denied: scope `{0}` is disabled for this session")]
    PermissionDenied(&'static str),
    #[error("session expired")]
    SessionExpired,
    #[error("session was explicitly terminated by the host user")]
    Terminated,
    #[error("no pending approval request")]
    NoPendingRequest,
    #[error("session ID mismatch")]
    SessionIdMismatch,
}

/// Persistent cryptographic peer identity (used by `iroh` QUIC dialing).
#[derive(Clone)]
pub struct PeerIdentity {
    pub verifying_key: VerifyingKey,
    pub pairing_id: String,
    pub short_fingerprint: String,
}

impl PeerIdentity {
    /// Generate a fresh Ed25519 identity backed by OS CSPRNG.
    pub fn generate() -> Self {
        let mut csprng = OsRng;
        let mut seed = [0u8; 32];
        csprng.fill_bytes(&mut seed);
        let signing = SigningKey::from_bytes(&seed);
        let verifying_key = signing.verifying_key();
        Self::from_verifying_key(verifying_key)
    }

    pub fn from_verifying_key(verifying_key: VerifyingKey) -> Self {
        let mut hasher = Sha256::new();
        hasher.update(verifying_key.as_bytes());
        let digest = hasher.finalize();

        // Derive human-friendly 9-digit ID from first 8 bytes of SHA-256(pubkey).
        let num = u64::from_be_bytes(digest[0..8].try_into().expect("8 bytes")) % 1_000_000_000;
        let raw = format!("{num:09}");
        let pairing_id = format!("{}-{}-{}", &raw[0..3], &raw[3..6], &raw[6..9]);

        // Short human-verifiable fingerprint (e.g. "A3F9-88C2") for anti-spoofing modal.
        let fp_hex = hex::encode_upper(&digest[8..12]);
        let short_fingerprint = format!("{}-{}", &fp_hex[0..4], &fp_hex[4..8]);

        Self {
            verifying_key,
            pairing_id,
            short_fingerprint,
        }
    }
}

/// Single tamper-evident audit record chained via SHA-256.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEntry {
    pub seq: u64,
    pub timestamp_ms: u64,
    pub event: String,
    pub prev_hash: String,
    pub hash: String,
}

/// Bounded ring-buffer hash-chained audit log.
#[derive(Debug, Default)]
pub struct AuditLog {
    entries: std::collections::VecDeque<AuditEntry>,
    next_seq: u64,
    last_hash: String,
}

impl AuditLog {
    pub fn new() -> Self {
        Self {
            entries: std::collections::VecDeque::with_capacity(64),
            next_seq: 1,
            last_hash: "0".repeat(64),
        }
    }

    /// Record an event. Callers must NEVER pass passwords or raw typed secrets.
    pub fn record(&mut self, timestamp_ms: u64, event: impl Into<String>) -> &AuditEntry {
        let event = event.into();
        let mut hasher = Sha256::new();
        hasher.update(self.next_seq.to_be_bytes());
        hasher.update(timestamp_ms.to_be_bytes());
        hasher.update(self.last_hash.as_bytes());
        hasher.update(event.as_bytes());
        let hash = hex::encode(hasher.finalize());

        let entry = AuditEntry {
            seq: self.next_seq,
            timestamp_ms,
            event,
            prev_hash: self.last_hash.clone(),
            hash: hash.clone(),
        };
        self.next_seq += 1;
        self.last_hash = hash;

        if self.entries.len() >= MAX_AUDIT_ENTRIES {
            self.entries.pop_front();
        }
        self.entries.push_back(entry);
        self.entries.back().expect("just pushed")
    }

    pub fn entries(&self) -> Vec<AuditEntry> {
        self.entries.iter().cloned().collect()
    }

    /// Verify unbroken SHA-256 chain across retained entries.
    pub fn verify_chain(&self) -> bool {
        let mut prev: Option<&str> = None;
        for entry in &self.entries {
            if let Some(expected_prev) = prev
                && entry.prev_hash != expected_prev
            {
                return false;
            }
            let mut hasher = Sha256::new();
            hasher.update(entry.seq.to_be_bytes());
            hasher.update(entry.timestamp_ms.to_be_bytes());
            hasher.update(entry.prev_hash.as_bytes());
            hasher.update(entry.event.as_bytes());
            if hex::encode(hasher.finalize()) != entry.hash {
                return false;
            }
            prev = Some(&entry.hash);
        }
        true
    }
}

/// Compute exponential-jitter reconnect delay (capped at 5 s for instant 24/7 recovery).
pub fn reconnect_backoff_ms(attempt: u32) -> u64 {
    let shift = attempt.min(6);
    let base = 100u64.saturating_mul(1u64 << shift);
    base.min(MAX_RECONNECT_BACKOFF_MS)
}

/// Core host session controller enforcing trust boundaries and emergency hotkeys.
pub struct SessionController {
    pub identity: PeerIdentity,
    pub state: SessionState,
    pub mode: Option<SessionMode>,
    pub caller_label: Option<String>,
    pub caller_fingerprint: Option<String>,
    pub granted_scopes: Option<PermissionScopes>,
    pub pause_hotkey: PauseHotkeyMode,
    pending_request: Option<ConnectionRequest>,
    expires_at_ms: Option<u64>,
    last_esc_ms: Option<u64>,
    pub reconnect_attempts: u32,
    pub audit: AuditLog,
}

impl SessionController {
    pub fn new(identity: PeerIdentity) -> Self {
        Self {
            identity,
            state: SessionState::Idle,
            mode: None,
            caller_label: None,
            caller_fingerprint: None,
            granted_scopes: None,
            pause_hotkey: PauseHotkeyMode::default(),
            pending_request: None,
            expires_at_ms: None,
            last_esc_ms: None,
            reconnect_attempts: 0,
            audit: AuditLog::new(),
        }
    }

    /// Receive an inbound pairing request from a Human or AI Agent.
    pub fn receive_request(&mut self, mut req: ConnectionRequest) -> Result<(), DaemonError> {
        req.target_id = normalize_pairing_id(&req.target_id)?;
        req.caller_label = validate_label(&req.caller_label)?;

        if matches!(
            self.state,
            SessionState::Live | SessionState::Paused | SessionState::Reconnecting
        ) {
            return Err(DaemonError::SessionNotLive(self.state));
        }

        self.state = SessionState::AwaitingApproval;
        self.audit.record(
            req.timestamp_ms,
            format!(
                "connect_request mode={:?} label={} fp={}",
                req.mode, req.caller_label, req.caller_fingerprint
            ),
        );
        self.pending_request = Some(req);
        Ok(())
    }

    /// Apply host user's Approve / Reject decision.
    pub fn apply_decision(
        &mut self,
        decision: ApprovalDecision,
        now_ms: u64,
    ) -> Result<SessionState, DaemonError> {
        let pending = self
            .pending_request
            .take()
            .ok_or(DaemonError::NoPendingRequest)?;
        if pending.session_id != decision.session_id {
            self.pending_request = Some(pending);
            return Err(DaemonError::SessionIdMismatch);
        }

        if !decision.approved {
            self.state = SessionState::Terminated;
            self.audit.record(
                now_ms,
                format!("rejected fp={}", pending.caller_fingerprint),
            );
            return Ok(self.state);
        }

        // Security invariants (Cloudflare Security Audit F-02):
        // 1. Force password redaction ON for AI agents regardless of client flags.
        // 2. Use overflow-safe checked math for session TTL expiration.
        let mut enforced_scopes = decision.granted_scopes;
        if pending.mode == SessionMode::Agent {
            enforced_scopes.password_redaction = true;
        }

        self.mode = Some(pending.mode);
        self.caller_label = Some(pending.caller_label);
        self.caller_fingerprint = Some(pending.caller_fingerprint.clone());
        self.granted_scopes = Some(enforced_scopes);
        self.pause_hotkey = decision.pause_hotkey;
        self.expires_at_ms = decision
            .ttl_seconds
            .and_then(|s| s.checked_mul(1000))
            .map(|ms| now_ms.saturating_add(ms));
        self.reconnect_attempts = 0;
        self.state = SessionState::Live;

        self.audit.record(
            now_ms,
            format!(
                "approved mode={:?} fp={} redact={} clipboard={} files={}",
                pending.mode,
                pending.caller_fingerprint,
                enforced_scopes.password_redaction,
                enforced_scopes.clipboard_sync,
                enforced_scopes.file_transfer
            ),
        );
        Ok(self.state)
    }

    /// Handle OS-level Escape key press before it ever reaches the remote peer.
    /// Returns `true` if the session transitioned to `Paused`.
    pub fn on_host_escape_key(&mut self, now_ms: u64) -> bool {
        if self.state != SessionState::Live {
            return false;
        }
        let should_pause = match self.pause_hotkey {
            PauseHotkeyMode::SingleEsc => true,
            PauseHotkeyMode::DoubleEsc => {
                if let Some(prev) = self.last_esc_ms {
                    now_ms.saturating_sub(prev) <= DOUBLE_ESC_WINDOW_MS
                } else {
                    false
                }
            }
        };
        if should_pause {
            self.last_esc_ms = None;
            self.pause(now_ms, "host_escape_hotkey");
            true
        } else {
            self.last_esc_ms = Some(now_ms);
            false
        }
    }

    pub fn pause(&mut self, now_ms: u64, reason: &str) {
        if self.state == SessionState::Live {
            self.state = SessionState::Paused;
            self.audit.record(now_ms, format!("paused reason={reason}"));
        }
    }

    pub fn resume(&mut self, now_ms: u64) -> Result<(), DaemonError> {
        if let Some(exp) = self.expires_at_ms
            && now_ms >= exp
        {
            self.kill(now_ms, "ttl_expired");
            return Err(DaemonError::SessionExpired);
        }
        if self.state == SessionState::Paused || self.state == SessionState::Reconnecting {
            self.state = SessionState::Live;
            self.reconnect_attempts = 0;
            self.audit.record(now_ms, "resumed");
        }
        Ok(())
    }

    /// Transient network drop enters auto-reconnect (24/7 persistence).
    /// Only explicit user kill or TTL expiration terminates the session.
    pub fn on_network_drop(&mut self, now_ms: u64) -> Option<u64> {
        if matches!(
            self.state,
            SessionState::Live | SessionState::Paused | SessionState::Reconnecting
        ) {
            self.state = SessionState::Reconnecting;
            let delay = reconnect_backoff_ms(self.reconnect_attempts);
            self.reconnect_attempts = self.reconnect_attempts.saturating_add(1);
            self.audit.record(
                now_ms,
                format!(
                    "reconnecting attempt={} backoff_ms={delay}",
                    self.reconnect_attempts
                ),
            );
            Some(delay)
        } else {
            None
        }
    }

    /// Hard kill switch (Cross button / Ctrl+Shift+X). Revokes scopes immediately.
    pub fn kill(&mut self, now_ms: u64, reason: &str) {
        self.state = SessionState::Terminated;
        self.granted_scopes = None;
        self.pending_request = None;
        self.expires_at_ms = None;
        self.last_esc_ms = None;
        self.audit
            .record(now_ms, format!("terminated reason={reason}"));
    }

    /// Validate and authorize an inbound remote input event at the daemon boundary.
    pub fn authorize_input(&mut self, event: &InputEvent, now_ms: u64) -> Result<(), DaemonError> {
        if let Some(exp) = self.expires_at_ms
            && now_ms >= exp
        {
            self.kill(now_ms, "ttl_expired");
            return Err(DaemonError::SessionExpired);
        }
        if self.state != SessionState::Live {
            return Err(DaemonError::SessionNotLive(self.state));
        }
        let scopes = self.granted_scopes.ok_or(DaemonError::Terminated)?;
        if !scopes.input_control {
            return Err(DaemonError::PermissionDenied("input_control"));
        }
        event.validate()?;
        Ok(())
    }

    /// Hard-enforce clipboard permission scope.
    pub fn authorize_clipboard(&self) -> Result<(), DaemonError> {
        if self.state != SessionState::Live {
            return Err(DaemonError::SessionNotLive(self.state));
        }
        let scopes = self.granted_scopes.ok_or(DaemonError::Terminated)?;
        if !scopes.clipboard_sync {
            return Err(DaemonError::PermissionDenied("clipboard_sync"));
        }
        Ok(())
    }

    /// Hard-enforce file transfer permission scope.
    pub fn authorize_file_transfer(&self) -> Result<(), DaemonError> {
        if self.state != SessionState::Live {
            return Err(DaemonError::SessionNotLive(self.state));
        }
        let scopes = self.granted_scopes.ok_or(DaemonError::Terminated)?;
        if !scopes.file_transfer {
            return Err(DaemonError::PermissionDenied("file_transfer"));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use remoq_proto::MouseButton;

    fn sample_req(mode: SessionMode) -> ConnectionRequest {
        ConnectionRequest {
            session_id: "sess-001".into(),
            target_id: "741902518".into(),
            caller_label: "Muse".into(),
            caller_fingerprint: "A1B2-C3D4".into(),
            mode,
            requested_scopes: mode.default_permissions(),
            timestamp_ms: 1_000,
        }
    }

    #[test]
    fn double_esc_pauses_and_resume_restores() {
        let mut ctrl = SessionController::new(PeerIdentity::generate());
        let req = sample_req(SessionMode::Agent);
        ctrl.receive_request(req.clone()).unwrap();
        ctrl.apply_decision(
            ApprovalDecision {
                session_id: req.session_id,
                approved: true,
                granted_scopes: SessionMode::Agent.default_permissions(),
                ttl_seconds: None,
                pause_hotkey: PauseHotkeyMode::DoubleEsc,
            },
            1_100,
        )
        .unwrap();

        assert_eq!(ctrl.state, SessionState::Live);
        // First Esc alone does not pause in DoubleEsc mode.
        assert!(!ctrl.on_host_escape_key(2_000));
        assert_eq!(ctrl.state, SessionState::Live);
        // Second Esc within 450 ms pauses immediately.
        assert!(ctrl.on_host_escape_key(2_200));
        assert_eq!(ctrl.state, SessionState::Paused);

        // Input rejected while paused.
        let click = InputEvent::Click {
            x: 10,
            y: 10,
            button: MouseButton::Left,
            double: false,
        };
        assert!(ctrl.authorize_input(&click, 2_300).is_err());

        // Resume restores control instantly.
        ctrl.resume(2_400).unwrap();
        assert_eq!(ctrl.state, SessionState::Live);
        assert!(ctrl.authorize_input(&click, 2_500).is_ok());

        // Clipboard & file transfer remain hard-blocked for agents.
        assert!(matches!(
            ctrl.authorize_clipboard(),
            Err(DaemonError::PermissionDenied("clipboard_sync"))
        ));
        assert!(matches!(
            ctrl.authorize_file_transfer(),
            Err(DaemonError::PermissionDenied("file_transfer"))
        ));

        // Audit chain intact.
        assert!(ctrl.audit.verify_chain());
    }

    #[test]
    fn network_drop_reconnects_never_terminates() {
        let mut ctrl = SessionController::new(PeerIdentity::generate());
        let req = sample_req(SessionMode::Agent);
        ctrl.receive_request(req.clone()).unwrap();
        ctrl.apply_decision(
            ApprovalDecision {
                session_id: req.session_id,
                approved: true,
                granted_scopes: SessionMode::Agent.default_permissions(),
                ttl_seconds: None,
                pause_hotkey: PauseHotkeyMode::SingleEsc,
            },
            1_100,
        )
        .unwrap();

        assert_eq!(ctrl.on_network_drop(5_000), Some(100));
        assert_eq!(ctrl.state, SessionState::Reconnecting);
        assert_eq!(ctrl.on_network_drop(5_200), Some(200));
        ctrl.resume(5_500).unwrap();
        assert_eq!(ctrl.state, SessionState::Live);

        // Only explicit kill terminates.
        ctrl.kill(6_000, "user_clicked_close");
        assert_eq!(ctrl.state, SessionState::Terminated);
        assert!(ctrl.on_network_drop(6_500).is_none());
    }

    #[test]
    fn audit_log_detects_tampering() {
        let mut log = AuditLog::new();
        log.record(1, "ev1");
        log.record(2, "ev2");
        assert!(log.verify_chain());
        log.entries[0].event = "tampered".into();
        assert!(!log.verify_chain());
    }
}
