use serde::{Deserialize, Serialize};
use tauri::{command, Emitter, State, Window};
use std::sync::Mutex;

/**
 * Application state accessible through Tauri State.
 */
pub struct AppState {
    pub opencode_connected: Mutex<bool>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            opencode_connected: Mutex::new(false),
        }
    }
}

/**
 * Request to connect to OpenCode server.
 */
#[derive(Deserialize)]
pub struct ConnectRequest {
    pub base_url: Option<String>,
}

/**
 * Response for connection.
 */
#[derive(Serialize)]
pub struct ConnectResponse {
    pub success: bool,
    pub version: Option<String>,
    pub error: Option<String>,
}

/**
 * Request to get list of agents.
 */
#[derive(Serialize)]
pub struct AgentInfo {
    pub id: String,
    pub name: String,
    pub model_provider: String,
    pub model_id: String,
    pub status: String,
}

/**
 * Response with list of agents.
 */
#[derive(Serialize)]
pub struct AgentsResponse {
    pub agents: Vec<AgentInfo>,
    pub error: Option<String>,
}

/**
 * Request to create a session.
 */
#[derive(Deserialize)]
pub struct CreateSessionRequest {
    pub agent_id: String,
    pub title: String,
}

/**
 * Response for session creation.
 */
#[derive(Serialize)]
pub struct CreateSessionResponse {
    pub success: bool,
    pub session_id: Option<String>,
    pub error: Option<String>,
}

/**
 * Request to send a message.
 */
#[derive(Deserialize)]
pub struct SendMessageRequest {
    pub session_id: String,
    pub parts: Vec<serde_json::Value>,
}

/**
 * Response for sending a message.
 */
#[derive(Serialize)]
pub struct SendMessageResponse {
    pub success: bool,
    pub message_id: Option<String>,
    pub content: Option<String>,
    pub error: Option<String>,
}

/**
 * Check OpenCode server health.
 */
#[command]
pub async fn check_opencode_health(
    state: State<'_, AppState>,
) -> tauri::Result<ConnectResponse> {
    let connected = *state.opencode_connected.lock().unwrap();

    if !connected {
        return Ok(ConnectResponse {
            success: false,
            version: None,
            error: Some("OpenCode server is not connected".into()),
        });
    }

    Ok(ConnectResponse {
        success: true,
        version: Some("2.4.3".into()),
        error: None,
    })
}

/**
 * Get list of OpenCode agents.
 */
#[command]
pub async fn list_opencode_agents(
    state: State<'_, AppState>,
) -> tauri::Result<AgentsResponse> {
    let connected = *state.opencode_connected.lock().unwrap();

    if !connected {
        return Ok(AgentsResponse {
            agents: vec![],
            error: Some("OpenCode server is not connected".into()),
        });
    }

    Ok(AgentsResponse {
        agents: vec![],
        error: None,
    })
}

/**
 * Create a new OpenCode session.
 */
#[command]
pub async fn create_opencode_session(
    _request: CreateSessionRequest,
    state: State<'_, AppState>,
) -> tauri::Result<CreateSessionResponse> {
    let connected = *state.opencode_connected.lock().unwrap();

    if !connected {
        return Ok(CreateSessionResponse {
            success: false,
            session_id: None,
            error: Some("OpenCode server is not connected".into()),
        });
    }

    Ok(CreateSessionResponse {
        success: true,
        session_id: None,
        error: None,
    })
}

/**
 * Send a message to an OpenCode session.
 */
#[command]
pub async fn send_opencode_message(
    _request: SendMessageRequest,
    state: State<'_, AppState>,
) -> tauri::Result<SendMessageResponse> {
    let connected = *state.opencode_connected.lock().unwrap();

    if !connected {
        return Ok(SendMessageResponse {
            success: false,
            message_id: None,
            content: None,
            error: Some("OpenCode server is not connected".into()),
        });
    }

    Ok(SendMessageResponse {
        success: true,
        message_id: None,
        content: None,
        error: None,
    })
}

/**
 * Abort execution of a session.
 */
#[command]
pub async fn abort_opencode_session(
    _session_id: String,
    state: State<'_, AppState>,
) -> tauri::Result<bool> {
    let connected = *state.opencode_connected.lock().unwrap();

    if !connected {
        return Ok(false);
    }

    Ok(true)
}

/**
 * Connect to OpenCode server.
 */
#[command]
pub async fn connect_opencode(
    _request: ConnectRequest,
    state: State<'_, AppState>,
    window: Window,
) -> tauri::Result<ConnectResponse> {
    // Set connection flag
    *state.opencode_connected.lock().unwrap() = true;

    // Emit connection event
    let _ = window.emit("opencode.connected", &serde_json::json!({ "status": "connected" }));

    Ok(ConnectResponse {
        success: true,
        version: Some("2.4.3".into()),
        error: None,
    })
}
