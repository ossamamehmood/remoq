use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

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

#[cfg(windows)]
mod desktop;
#[cfg(unix)]
#[path = "unix.rs"]
mod desktop;

pub fn tool_definitions() -> Value {
    let empty = json!({"type":"object","properties":{},"additionalProperties":false});
    let mut tools = vec![];
    for (name, description) in [
        (
            "remoq_connect",
            "Ask the local user for a local session. Every action requires separate approval.",
        ),
        ("remoq_status", "Read local session status."),
        (
            "remoq_screenshot",
            "Ask to share the entire primary screen, including sensitive information.",
        ),
        ("remoq_disconnect", "End local session."),
    ] {
        tools.push(json!({"name":name,"description":description,"inputSchema":empty}));
    }
    for (name, properties) in [
        (
            "remoq_click",
            json!({"x":{"type":"integer","minimum":0},"y":{"type":"integer","minimum":0}}),
        ),
        (
            "remoq_type",
            json!({"text":{"type":"string","minLength":1,"maxLength":256}}),
        ),
    ] {
        tools.push(json!({"name":name,"description":"Ask user to left-click primary screen coordinates or type literal printable ASCII text in the focused window.","inputSchema":{"type":"object","required":properties.as_object().unwrap().keys().collect::<Vec<_>>(),"properties":properties,"additionalProperties":false}}));
    }
    Value::Array(tools)
}

#[derive(Default)]
pub struct McpServer {
    last_approved: Option<std::time::Instant>,
}
impl McpServer {
    pub fn new() -> Self {
        Self::default()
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
        req.id.as_ref()?;

        if !req
            .id
            .as_ref()
            .is_some_and(|v| v.is_string() || v.is_i64() || v.is_u64())
            || req.jsonrpc != "2.0"
        {
            return Some(json!({"jsonrpc":"2.0","id":req.id,"error":{"code":-32600,"message":"Invalid request"}}).to_string());
        }
        let resp = match req.method.as_str() {
            "ping" => JsonRpcResponse {
                jsonrpc: "2.0",
                id: req.id,
                result: Some(json!({})),
                error: None,
            },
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
                error: Some(
                    json!({ "code": -32601, "message": format!("method not found: {}", req.method) }),
                ),
            },
        };
        serde_json::to_string(&resp).ok()
    }

    fn handle_tool_call(&mut self, id: Option<Value>, params: &Value) -> JsonRpcResponse {
        let name = params.get("name").and_then(Value::as_str).unwrap_or("");
        let args = params
            .get("arguments")
            .cloned()
            .unwrap_or_else(|| json!({}));

        let result = self
            .call(name, &args)
            .unwrap_or_else(|e| json!({"isError":true,"content":[{"type":"text","text":e}]}));
        JsonRpcResponse {
            jsonrpc: "2.0",
            id,
            result: Some(result),
            error: None,
        }
    }

    fn perform_approved(
        &mut self,
        perform: impl FnOnce(std::time::Instant) -> Result<Value, &'static str>,
    ) -> Result<Value, &'static str> {
        let last = self
            .last_approved
            .ok_or("Connect and obtain approval first")?;
        let result = perform(last)?;
        // Status polling, declined prompts and failed input never renew consent.
        self.last_approved = Some(std::time::Instant::now());
        Ok(result)
    }

    fn call(&mut self, name: &str, args: &Value) -> Result<Value, &'static str> {
        let text = |message: &str| Ok(json!({"content":[{"type":"text","text":message}]}));
        if self
            .last_approved
            .is_some_and(|t| t.elapsed().as_secs() >= 600)
        {
            self.last_approved = None;
        }
        match name {
            "remoq_disconnect" => {
                self.last_approved = None;
                text("Disconnected")
            }
            "remoq_status" => text(if self.last_approved.is_some() {
                "Connected locally"
            } else {
                "Disconnected"
            }),
            "remoq_connect" => {
                self.last_approved = None;
                {
                    desktop::approve(
                        "Start a local agent session? Approve each screenshot, click and text entry separately. The session ends after 10 minutes without a successful approved action.",
                    )?;
                    self.last_approved = Some(std::time::Instant::now());
                    text("Connected locally. Expires after ten idle minutes.")
                }
            }
            "remoq_click" | "remoq_type" | "remoq_screenshot" => {
                self.perform_approved(|last| desktop::perform(name, args, last))
            }
            _ => Err("Unknown tool"),
        }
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
        assert!(list.contains("remoq_screenshot"));
        assert!(list.contains("remoq_type"));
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
    fn notifications_cannot_start_sessions() {
        let mut srv = McpServer::new();
        assert!(
            srv.handle_line(
                r#"{"jsonrpc":"2.0","method":"tools/call","params":{"name":"remoq_connect"}}"#
            )
            .is_none()
        );
        assert!(srv.last_approved.is_none());
    }
    #[test]
    fn only_successful_approved_actions_refresh_idle_time() {
        let last = std::time::Instant::now() - std::time::Duration::from_secs(590);
        let mut srv = McpServer {
            last_approved: Some(last),
        };
        srv.call("remoq_status", &json!({})).unwrap();
        assert!(srv.perform_approved(|_| Err("User declined")).is_err());
        assert_eq!(srv.last_approved, Some(last));
        srv.perform_approved(|_| Ok(json!({}))).unwrap();
        assert!(srv.last_approved.unwrap() > last);
        srv.call("remoq_disconnect", &json!({})).unwrap();
        assert!(srv.last_approved.is_none());
    }
    #[test]
    fn expired_sessions_fail_closed() {
        let mut srv = McpServer::new();
        srv.last_approved = Some(std::time::Instant::now() - std::time::Duration::from_secs(601));
        assert!(srv.call("remoq_screenshot", &json!({})).is_err());
    }
}
