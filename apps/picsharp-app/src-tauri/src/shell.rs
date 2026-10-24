use log::{error, info};
use tauri::ipc::Response;
use tauri::command;

#[cfg(target_os = "windows")]
use winreg::enums::*;
#[cfg(target_os = "windows")]
use winreg::RegKey;

const VERB_KEY_NAME: &str = "PicSharp.Compress";

#[cfg(target_os = "windows")]
fn context_menu_targets() -> Vec<String> {
    // Perceived types cover most formats; per-extension keys act as a fallback
    // for formats whose ProgID does not declare a perceived type (svg, webp...).
    [
        "image",
        "video",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".avif",
        ".gif",
        ".tif",
        ".tiff",
        ".svg",
        ".bmp",
        ".mp4",
        ".mov",
        ".m4v",
        ".mkv",
        ".webm",
        ".avi",
        ".mpg",
        ".mpeg",
        ".wmv",
        ".flv",
        ".3gp",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect()
}

#[cfg(target_os = "windows")]
fn verb_path(target: &str) -> String {
    format!(
        "Software\\Classes\\SystemFileAssociations\\{}\\shell\\{}",
        target, VERB_KEY_NAME
    )
}

#[cfg(target_os = "windows")]
fn set_context_menu(enabled: bool, label: &str) -> Result<(), String> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe.to_string_lossy().to_string();

    for target in context_menu_targets() {
        let path = verb_path(&target);
        if enabled {
            let (verb, _) = hkcu
                .create_subkey(&path)
                .map_err(|e| format!("Failed to create {}: {}", path, e))?;
            verb.set_value("", &label)
                .map_err(|e| format!("Failed to set verb label: {}", e))?;
            verb.set_value("Icon", &exe_str)
                .map_err(|e| format!("Failed to set verb icon: {}", e))?;
            let (command, _) = hkcu
                .create_subkey(format!("{}\\command", path))
                .map_err(|e| format!("Failed to create {}\\command: {}", path, e))?;
            command
                .set_value("", &format!("\"{}\" \"%1\"", exe_str))
                .map_err(|e| format!("Failed to set verb command: {}", e))?;
        } else {
            // Missing keys are fine when removing
            let _ = hkcu.delete_subkey_all(&path);
        }
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn context_menu_enabled() -> bool {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    hkcu.open_subkey(verb_path("image")).is_ok()
}

#[cfg(target_os = "windows")]
#[command]
pub fn ipc_set_shell_context_menu(enabled: bool, label: String) -> Response {
    let result = set_context_menu(enabled, &label);
    match result {
        Ok(()) => {
            info!(
                "[Shell Context Menu] -> {}",
                if enabled { "registered" } else { "removed" }
            );
            Response::new(
                serde_json::json!({
                    "success": true,
                })
                .to_string(),
            )
        }
        Err(error) => {
            error!("[Shell Context Menu] -> Failed to update: {}", error);
            Response::new(
                serde_json::json!({
                    "success": false,
                    "error": error,
                })
                .to_string(),
            )
        }
    }
}

#[cfg(target_os = "windows")]
#[command]
pub fn ipc_shell_context_menu_enabled() -> bool {
    context_menu_enabled()
}

// Non-Windows stubs so the invoke handler list stays platform-independent
#[cfg(not(target_os = "windows"))]
#[command]
pub fn ipc_set_shell_context_menu(enabled: bool, label: String) -> Response {
    let _ = (enabled, label);
    Response::new(
        serde_json::json!({
            "success": false,
            "error": "Shell context menu is only supported on Windows",
        })
        .to_string(),
    )
}

#[cfg(not(target_os = "windows"))]
#[command]
pub fn ipc_shell_context_menu_enabled() -> bool {
    false
}
