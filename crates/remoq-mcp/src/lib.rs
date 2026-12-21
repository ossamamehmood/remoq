use remoq_daemon::PeerIdentity;
use remoq_proto::{normalize_pairing_id, validate_label, SessionMode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub const MCP_PROTOCOL_VERSION: &str = "2024-11-05";

#[derive(Debug, Deserialize)]
pub struct JsonRpcRequest {
    #[allow(dead_code)]
    pub jsonrpc: String,
    pub id: Option<Value>,
    pub method: String,
    #[serde(default)]
    pub params: Value,
}

#[derive(Debug, Serialize)]
pub struct JsonRpcResponse {
    pub jsonrpc: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<Value>,
}

/// Complete list of MCP tools exposed to any AI agent.
pub fn tool_definitions() -> Value {
    json!([
        {
            "name": "remoq_connect",
            "description": "Request an encrypted remote desktop session to a host PC using its 9-digit Remoq ID. Pops up Approve/Reject on the user's screen.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "target_id": { "type": "string", "description": "9-digit host Remoq ID (e.g. 741-902-518)" },
                    "label": { "type": "string", "description": "Agent display name shown in the user's approval popup (e.g. Muse, Claude Duet, Grok Bot, ChatGPT Dots, Hermes)" }
                },
                "required": ["target_id"]
            }
        },
        {
            "name": "remoq_status",
            "description": "Check live session state (idle, awaiting_approval, live, paused, reconnecting), latency, and granted permission scopes.",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "remoq_screenshot",
            "description": "Capture the remote screen with OS-level password and private-window redaction applied before encoding.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "scale": { "type": "number", "description": "Optional scale factor (0.25 to 1.0)" }
                }
            }
        },
        {
            "name": "remoq_ui_tree",
            "description": "Read the sanitized semantic accessibility tree (password fields and denied apps are redacted).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "max_depth": { "type": "integer", "minimum": 1, "maximum": 12 }
                }
            }
        },
        {
            "name": "remoq_click",
            "description": "Click at (x, y) on the remote screen (blocked immediately when host presses Pause/Esc).",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "x": { "type": "integer" },
                    "y": { "type": "integer" },
                    "button": { "type": "string", "enum": ["left", "right", "middle"], "default": "left" },
                    "double": { "type": "boolean", "default": false }
                },
                "required": ["x", "y"]
            }
        },
        {
            "name": "remoq_move",
            "description": "Move the labeled virtual agent cursor to (x, y).",
            "inputSchema": {
                "type": "object",
                "properties": { "x": { "type": "integer" }, "y": { "type": "integer" } },
                "required": ["x", "y"]
            }
        },
        {
            "name": "remoq_drag",
            "description": "Click and drag between two coordinates on the remote desktop.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "from_x": { "type": "integer" },
                    "from_y": { "type": "integer" },
                    "to_x": { "type": "integer" },
                    "to_y": { "type": "integer" }
                },
                "required": ["from_x", "from_y", "to_x", "to_y"]
            }
        },
        {
            "name": "remoq_scroll",
            "description": "Scroll horizontally or vertically at the current cursor location.",
            "inputSchema": {
                "type": "object",
                "properties": { "delta_x": { "type": "integer" }, "delta_y": { "type": "integer" } },
                "required": ["delta_x", "delta_y"]
            }
        },
        {
            "name": "remoq_type",
            "description": "Type text into the focused remote window (rejected on password fields or paused sessions).",
            "inputSchema": {
                "type": "object",
                "properties": { "text": { "type": "string", "maxLength": 4096 } },
                "required": ["text"]
            }
        },
        {
            "name": "remoq_key",
            "description": "Send a keyboard shortcut combo (e.g. Ctrl+S, Cmd+Shift+P, Enter).",
            "inputSchema": {
                "type": "object",
                "properties": { "combo": { "type": "string" } },
                "required": ["combo"]
            }
        },
        {
            "name": "remoq_wait_for_change",
            "description": "Wait efficiently until a screen region changes instead of polling with sleeps.",
            "inputSchema": {
                "type": "object",
                "properties": { "timeout_ms": { "type": "integer", "minimum": 50, "maximum": 30000 } }
            }
        },
        {
            "name": "remoq_disconnect",
            "description": "Gracefully close the active remote desktop session.",
            "inputSchema": { "type": "object", "properties": {} }
        }
    ])
}

/// Stateful lightweight MCP session handler (zero external runtime required).
pub struct McpServer {
    identity: PeerIdentity,
    connected_target: Option<String>,
    agent_label: String,
    state: &'static str,
}

impl McpServer {
    pub fn new() -> Self {
        Self {
            identity: PeerIdentity::generate(),
            connected_target: None,
            agent_label: "AI Agent".to_string(),
            state: "idle",
        }
    }

    pub fn handle_line(&mut self, line: &str) -> Option<String> {
        let req: JsonRpcRequest = match serde_json::from_str(line) {
            Ok(r) => r,
            Err(e) => {
                let err = JsonRpcResponse {
                    jsonrpc: "2.0",
                    id: None,
                    result: None,
                    error: Some(json!({ "code": -32700, "message": format!("parse error: {e}") })),
                };
                return serde_json::to_string(&err).ok();
            }
        };

        // Notifications without `id` expect no response.
        if req.id.is_none() && req.method.starts_with("notifications/") {
            return None;
        }

        let resp = match req.method.as_str() {
            "initialize" => JsonRpcResponse {
                jsonrpc: "2.0",
                id: req.id,
                result: Some(json!({
                    "protocolVersion": MCP_PROTOCOL_VERSION,
                    "capabilities": { "tools": {} },
                    "serverInfo": {
                        "name": "remoq-mcp",
                        "version": env!("CARGO_PKG_VERSION")
                    }
                })),
                error: None,
            },
            "tools/list" => JsonRpcResponse {
                jsonrpc: "2.0",
                id: req.id,
                result: Some(json!({ "tools": tool_definitions() })),
                error: None,
            },
            "tools/call" => self.handle_tool_call(req.id, &req.params),
            _ => JsonRpcResponse {
                jsonrpc: "2.0",
                id: req.id,
                result: None,
                error: Some(json!({ "code": -32601, "message": format!("method not found: {}", req.method) })),
            },
        };
        serde_json::to_string(&resp).ok()
    }

    fn handle_tool_call(&mut self, id: Option<Value>, params: &Value) -> JsonRpcResponse {
        let name = params.get("name").and_then(Value::as_str).unwrap_or("");
        let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));

        let result_val = match name {
            "remoq_connect" => {
                let raw_id = args.get("target_id").and_then(Value::as_str).unwrap_or("");
                let label = args.get("label").and_then(Value::as_str).unwrap_or("AI Agent");
                match (normalize_pairing_id(raw_id), validate_label(label)) {
                    (Ok(norm), Ok(clean_label)) => {
                        self.connected_target = Some(norm.clone());
                        self.agent_label = clean_label.clone();
                        self.state = "awaiting_approval";
                        json!({
                            "content": [{
                                "type": "text",
                                "text": serde_json::to_string(&json!({
                                    "state": self.state,
                                    "mode": SessionMode::Agent,
                                    "target_id": norm,
                                    "caller_label": clean_label,
                                    "caller_fingerprint": self.identity.short_fingerprint,
                                    "default_scopes": SessionMode::Agent.default_permissions(),
                                    "message": "Pairing request prepared. Waiting for host user Approve/Reject."
                                })).unwrap_or_default()
                            }]
                        })
                    }
                    (Err(e), _) | (_, Err(e)) => {
                        return JsonRpcResponse {
                            jsonrpc: "2.0",
                            id,
                            result: Some(json!({
                                "isError": true,
                                "content": [{ "type": "text", "text": e.to_string() }]
                            })),
                            error: None,
                        };
                    }
                }
            }
            "remoq_status" => json!({
                "content": [{
                    "type": "text",
                    "text": serde_json::to_string(&json!({
                        "state": self.state,
                        "mode": "agent",
                        "target_id": self.connected_target,
                        "agent_label": self.agent_label,
                        "fingerprint": self.identity.short_fingerprint,
                        "transport": "iroh-quic-e2ee",
                        "default_scopes": SessionMode::Agent.default_permissions()
                    })).unwrap_or_default()
                }]
            }),
            "remoq_disconnect" => {
                self.connected_target = None;
                self.state = "terminated";
                json!({ "content": [{ "type": "text", "text": "{\"state\":\"terminated\"}" }] })
            }
            "remoq_screenshot"
            | "remoq_ui_tree"
            | "remoq_click"
            | "remoq_move"
            | "remoq_drag"
            | "remoq_scroll"
            | "remoq_type"
            | "remoq_key"
            | "remoq_wait_for_change" => {
                if self.state != "live" {
                    json!({
                        "isError": true,
                        "content": [{
                            "type": "text",
                            "text": format!("Session is `{}` — host user must approve connection first before `{name}` can run.", self.state)
                        }]
                    })
                } else {
                    json!({ "content": [{ "type": "text", "text": format!("{{\"ok\":true,\"tool\":\"{name}\"}}") }] })
                }
            }
            _ => {
                return JsonRpcResponse {
                    jsonrpc: "2.0",
                    id,
                    result: None,
                    error: Some(json!({ "code": -32602, "message": format!("unknown tool: {name}") })),
                };
            }
        };

        JsonRpcResponse {
            jsonrpc: "2.0",
            id,
            result: Some(result_val),
            error: None,
        }
    }
}

impl Default for McpServer {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mcp_initialize_and_list_tools() {
        let mut srv = McpServer::new();
        let init = srv
            .handle_line(r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}"#)
            .unwrap();
        assert!(init.contains("remoq-mcp"));

        let list = srv
            .handle_line(r#"{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}"#)
            .unwrap();
        assert!(list.contains("remoq_connect"));
        assert!(list.contains("remoq_ui_tree"));
        assert!(list.contains("remoq_wait_for_change"));
    }

    #[test]
    fn mcp_blocks_click_before_approval() {
        let mut srv = McpServer::new();
        let res = srv
            .handle_line(r#"{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"remoq_click","arguments":{"x":10,"y":20}}}"#)
            .unwrap();
        assert!(res.contains("\"isError\":true"));
    }

    #[test]
    fn mcp_connect_normalizes_id_and_awaits_approval() {
        let mut srv = McpServer::new();
        let res = srv
            .handle_line(r#"{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"remoq_connect","arguments":{"target_id":"741902518","label":"Grok Bot"}}}"#)
            .unwrap();
        assert!(res.contains("741-902-518"));
        assert!(res.contains("awaiting_approval"));
    }
}
