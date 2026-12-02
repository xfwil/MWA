mod storage;

use argon2::{
    password_hash::{
        rand_core::OsRng, PasswordHash, PasswordHasher as _, PasswordVerifier as _, SaltString,
    },
    Argon2,
};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use storage::Storage;
use tauri::{
    menu::{MenuBuilder, MenuItemBuilder},
    tray::TrayIconBuilder,
    webview::WebviewBuilder,
    Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl,
};

// ── Layout Constants ─────────────────────────────────────────

const SIDEBAR_W_DEFAULT: f64 = 184.0;
const TOPBAR_H: f64 = 44.0;

/// Current sidebar width in logical pixels (f64 bits). Changes when the
/// sidebar is collapsed/expanded so WhatsApp webviews can follow it.
static SIDEBAR_W: AtomicU64 = AtomicU64::new(SIDEBAR_W_DEFAULT.to_bits());

fn sidebar_w() -> f64 {
    f64::from_bits(SIDEBAR_W.load(Ordering::Relaxed))
}

// ── Data Models ──────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tab {
    pub id: String,
    pub title: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    pub title: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StoredSettings {
    #[serde(rename = "password_hash", alias = "password", default)]
    password_hash: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize)]
struct SettingsState {
    enabled: bool,
}

#[derive(Debug, Deserialize)]
struct SettingsUpdate {
    enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FloatingConfig {
    #[serde(rename = "floatingItem")]
    pub floating_item: bool,
    #[serde(rename = "floatingList")]
    pub floating_list: bool,
}

// ── WhatsApp Multiwebview Commands ──────────────────────────

fn get_tab_data_dir(tab_id: &str) -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("M-WA")
        .join("sessions")
        .join(tab_id)
}

fn validate_tab_id(tab_id: &str) -> Result<(), String> {
    let suffix = tab_id
        .strip_prefix("wa_")
        .ok_or_else(|| "Invalid account ID".to_string())?;
    if suffix.is_empty()
        || suffix.len() > 64
        || !suffix
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
    {
        return Err("Invalid account ID".into());
    }
    Ok(())
}

fn validate_tabs(tabs: &[Tab]) -> Result<(), String> {
    let mut ids = std::collections::HashSet::with_capacity(tabs.len());
    for tab in tabs {
        validate_tab_id(&tab.id)?;
        if !ids.insert(tab.id.as_str()) {
            return Err(format!("Duplicate account ID: {}", tab.id));
        }
        if tab.title.trim().is_empty() || tab.title.chars().count() > 80 {
            return Err(format!("Invalid account name for {}", tab.id));
        }
    }
    Ok(())
}

/// Calculate the content area size in logical pixels from the window's inner size.
fn content_size(window: &tauri::Window) -> Result<(f64, f64), String> {
    let inner = window.inner_size().map_err(|e| e.to_string())?;
    let scale = window.scale_factor().map_err(|e| e.to_string())?;
    let logical_w = inner.width as f64 / scale;
    let logical_h = inner.height as f64 / scale;
    Ok((logical_w - sidebar_w(), logical_h - TOPBAR_H))
}

const ZOOM_MIN: f64 = 0.25;
const ZOOM_MAX: f64 = 5.0;

fn clamp_zoom(zoom: f64) -> f64 {
    if zoom.is_finite() {
        zoom.clamp(ZOOM_MIN, ZOOM_MAX)
    } else {
        1.0
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ZoomChanged {
    tab_id: String,
    zoom: f64,
}

/// Apply the saved zoom and report every later change (Ctrl+scroll, Ctrl +/-/0,
/// or the topbar buttons) back to the main window so the UI can save it.
#[cfg(windows)]
fn init_zoom(app: &tauri::AppHandle, wv: &tauri::Webview, tab_id: String, zoom: f64) {
    use webview2_com::ZoomFactorChangedEventHandler;
    let app = app.clone();
    let _ = wv.with_webview(move |platform| unsafe {
        let controller = platform.controller();
        let _ = controller.SetZoomFactor(zoom);
        let mut token = 0i64;
        let _ = controller.add_ZoomFactorChanged(
            &ZoomFactorChangedEventHandler::create(Box::new(move |controller, _| {
                if let Some(controller) = controller {
                    let mut zoom = 1.0;
                    controller.ZoomFactor(&mut zoom)?;
                    let _ = app.emit_to(
                        "main",
                        "wa-zoom-changed",
                        ZoomChanged {
                            tab_id: tab_id.clone(),
                            zoom,
                        },
                    );
                }
                Ok(())
            })),
            &mut token,
        );
    });
}

#[cfg(not(windows))]
fn init_zoom(_app: &tauri::AppHandle, wv: &tauri::Webview, _tab_id: String, zoom: f64) {
    let _ = wv.set_zoom(zoom);
}

// IMPORTANT: All webview commands MUST be async to avoid deadlocking on Windows.
// WebView2 requires the main thread, and sync commands block it.

#[tauri::command]
async fn open_whatsapp_tab(
    app: tauri::AppHandle,
    tab_id: String,
    title: String,
    zoom: Option<f64>,
) -> Result<(), String> {
    validate_tab_id(&tab_id)?;
    let _ = title;
    // If webview already exists, just show and focus it
    if let Some(wv) = app.get_webview(&tab_id) {
        let _ = wv.show();
        let _ = wv.set_focus();
        return Ok(());
    }

    let window = app.get_window("main").ok_or("Main window not found")?;

    // Create isolated data directory for this tab's session
    let data_dir = get_tab_data_dir(&tab_id);
    std::fs::create_dir_all(&data_dir).map_err(|e| format!("Failed to create data dir: {}", e))?;

    let url: tauri::Url = "https://web.whatsapp.com"
        .parse()
        .map_err(|e| format!("Invalid URL: {}", e))?;

    let builder = WebviewBuilder::new(&tab_id, WebviewUrl::External(url))
        .data_directory(data_dir)
        .zoom_hotkeys_enabled(true)
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");

    let (w, h) = content_size(&window)?;

    let webview = window
        .add_child(
            builder,
            LogicalPosition::new(sidebar_w(), TOPBAR_H),
            LogicalSize::new(w.max(1.0), h.max(1.0)),
        )
        .map_err(|e| format!("Failed to add webview: {}", e))?;

    init_zoom(&app, &webview, tab_id, clamp_zoom(zoom.unwrap_or(1.0)));

    Ok(())
}

#[tauri::command]
async fn switch_whatsapp_tab(app: tauri::AppHandle, tab_id: String) -> Result<(), String> {
    validate_tab_id(&tab_id)?;
    let webviews = app.webviews();
    for (label, wv) in &webviews {
        if label.starts_with("wa_") {
            if *label == tab_id {
                let _ = wv.show();
                let _ = wv.set_focus();
            } else {
                let _ = wv.hide();
            }
        }
    }
    Ok(())
}

#[tauri::command]
async fn close_whatsapp_tab(app: tauri::AppHandle, tab_id: String) -> Result<(), String> {
    validate_tab_id(&tab_id)?;
    if let Some(wv) = app.get_webview(&tab_id) {
        wv.close().map_err(|e| format!("Failed to close: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
async fn set_whatsapp_zoom(app: tauri::AppHandle, tab_id: String, zoom: f64) -> Result<(), String> {
    validate_tab_id(&tab_id)?;
    let wv = app.get_webview(&tab_id).ok_or("Account is not open")?;
    wv.set_zoom(clamp_zoom(zoom)).map_err(|e| e.to_string())
}

#[tauri::command]
async fn hide_all_whatsapp_tabs(app: tauri::AppHandle) -> Result<(), String> {
    let webviews = app.webviews();
    for (label, wv) in &webviews {
        if label.starts_with("wa_") {
            let _ = wv.hide();
        }
    }
    Ok(())
}

#[tauri::command]
async fn resize_whatsapp_tabs(
    app: tauri::AppHandle,
    sidebar_width: Option<f64>,
) -> Result<(), String> {
    if let Some(w) = sidebar_width.filter(|w| w.is_finite() && *w >= 0.0) {
        SIDEBAR_W.store(w.to_bits(), Ordering::Relaxed);
    }
    let window = app.get_window("main").ok_or("Main window not found")?;

    let (w, h) = content_size(&window)?;

    let webviews = app.webviews();
    for (label, wv) in &webviews {
        if label.starts_with("wa_") {
            let _ = wv.set_position(LogicalPosition::new(sidebar_w(), TOPBAR_H));
            let _ = wv.set_size(LogicalSize::new(w.max(1.0), h.max(1.0)));
        }
    }
    Ok(())
}

// ── Tab Commands ─────────────────────────────────────────────

#[tauri::command]
fn load_tabs() -> Result<Vec<Tab>, String> {
    let storage = Storage::new();
    storage.read_json::<Vec<Tab>>("tabs.json").and_then(|opt| {
        let tabs = opt.unwrap_or_default();
        validate_tabs(&tabs)?;
        Ok(tabs)
    })
}

#[tauri::command]
fn save_tabs(tabs: Vec<Tab>) -> Result<(), String> {
    validate_tabs(&tabs)?;
    let storage = Storage::new();
    storage.write_json("tabs.json", &tabs)
}

#[tauri::command]
fn clear_tabs() -> Result<(), String> {
    let storage = Storage::new();
    storage.remove_file("tabs.json")
}

// ── Notes Commands ───────────────────────────────────────────

#[tauri::command]
fn load_notes() -> Result<Vec<Note>, String> {
    let storage = Storage::new();
    storage
        .read_json::<Vec<Note>>("notes/note.json")
        .map(|opt| opt.unwrap_or_default())
}

#[tauri::command]
fn save_notes(notes: Vec<Note>) -> Result<(), String> {
    let storage = Storage::new();
    storage.write_json("notes/note.json", &notes)
}

#[tauri::command]
fn add_note(title: String, note: String) -> Result<Vec<Note>, String> {
    let storage = Storage::new();
    let mut notes: Vec<Note> = storage
        .read_json("notes/note.json")
        .map_err(|e| e.to_string())?
        .unwrap_or_default();

    let next_id = notes
        .iter()
        .filter_map(|n| n.id.parse::<u64>().ok())
        .max()
        .unwrap_or(0)
        + 1;

    notes.push(Note {
        id: next_id.to_string(),
        title,
        note,
    });

    storage.write_json("notes/note.json", &notes)?;
    Ok(notes)
}

#[tauri::command]
fn update_note(id: String, title: String, note: String) -> Result<Vec<Note>, String> {
    let storage = Storage::new();
    let mut notes: Vec<Note> = storage
        .read_json("notes/note.json")
        .map_err(|e| e.to_string())?
        .unwrap_or_default();

    if let Some(n) = notes.iter_mut().find(|n| n.id == id) {
        n.title = title;
        n.note = note;
    } else {
        return Err(format!("Note with id {} not found", id));
    }

    storage.write_json("notes/note.json", &notes)?;
    Ok(notes)
}

#[tauri::command]
fn delete_note(id: String) -> Result<Vec<Note>, String> {
    let storage = Storage::new();
    let mut notes: Vec<Note> = storage
        .read_json("notes/note.json")
        .map_err(|e| e.to_string())?
        .unwrap_or_default();

    notes.retain(|n| n.id != id);
    storage.write_json("notes/note.json", &notes)?;
    Ok(notes)
}

// ── Settings Commands ────────────────────────────────────────

#[tauri::command]
fn load_settings() -> Result<SettingsState, String> {
    let storage = Storage::new();
    let settings = load_stored_settings(&storage)?;
    Ok(SettingsState {
        enabled: settings.enabled,
    })
}

#[tauri::command]
fn save_settings(settings: SettingsUpdate) -> Result<(), String> {
    let storage = Storage::new();
    let mut saved = load_stored_settings(&storage)?;
    if settings.enabled && saved.password_hash.is_empty() {
        return Err("Set a password before enabling the lock screen".into());
    }
    saved.enabled = settings.enabled;
    storage.write_json("setting/setting.json", &saved)
}

fn load_stored_settings(storage: &Storage) -> Result<StoredSettings, String> {
    let mut settings = storage
        .read_json::<StoredSettings>("setting/setting.json")
        .map(|opt| {
            opt.unwrap_or(StoredSettings {
                password_hash: String::new(),
                enabled: false,
            })
        })?;
    if !settings.password_hash.is_empty() && !settings.password_hash.starts_with("$argon2") {
        settings.password_hash = hash_password(&settings.password_hash)?;
        storage.write_json("setting/setting.json", &settings)?;
    }
    Ok(settings)
}

fn hash_password(password: &str) -> Result<String, String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|error| format!("Could not secure the lock password: {error}"))
}

#[tauri::command]
fn set_lock_password(password: String) -> Result<(), String> {
    if password.len() < 8 || !password.bytes().all(|byte| byte.is_ascii_alphanumeric()) {
        return Err("Use at least 8 letters or numbers for the lock password".into());
    }
    let storage = Storage::new();
    let mut settings = load_stored_settings(&storage)?;
    settings.password_hash = hash_password(&password)?;
    settings.enabled = true;
    storage.write_json("setting/setting.json", &settings)
}

#[tauri::command]
fn load_floating() -> Result<FloatingConfig, String> {
    let storage = Storage::new();
    let raw: Option<Vec<serde_json::Value>> = storage
        .read_json("setting/floating.json")
        .map_err(|e| e.to_string())?;

    match raw {
        Some(arr) if arr.len() >= 2 => {
            let item = arr[0]
                .get("floatingItem")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let list = arr[1]
                .get("floatingList")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            Ok(FloatingConfig {
                floating_item: item,
                floating_list: list,
            })
        }
        _ => Ok(FloatingConfig {
            floating_item: true,
            floating_list: true,
        }),
    }
}

#[tauri::command]
fn save_floating(config: FloatingConfig) -> Result<(), String> {
    let storage = Storage::new();
    let arr = serde_json::json!([
        { "floatingItem": config.floating_item },
        { "floatingList": config.floating_list }
    ]);
    storage.write_json("setting/floating.json", &arr)
}

// ── Lockscreen Commands ──────────────────────────────────────

#[tauri::command]
fn verify_password(password: String) -> Result<bool, String> {
    let storage = Storage::new();
    let settings = load_stored_settings(&storage)?;
    if settings.password_hash.is_empty() {
        return Ok(false);
    }
    let parsed = PasswordHash::new(&settings.password_hash)
        .map_err(|_| "Stored lock password hash is invalid".to_string())?;
    Ok(Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok())
}

#[tauri::command]
fn is_lockscreen_enabled() -> Result<bool, String> {
    let storage = Storage::new();
    Ok(load_stored_settings(&storage)?.enabled)
}

// ── Backup / Restore Commands ────────────────────────────────

#[tauri::command]
fn export_backup(dest_path: String) -> Result<String, String> {
    let storage = Storage::new();
    storage.export_backup(&dest_path)
}

#[tauri::command]
fn import_backup(src_path: String) -> Result<(), String> {
    let storage = Storage::new();
    storage.import_backup(&src_path)
}

#[tauri::command]
fn reset_all_data() -> Result<(), String> {
    let storage = Storage::new();
    storage.reset_all()
}

// ── App Setup ────────────────────────────────────────────────

pub fn run() {
    let storage = Storage::new();
    storage
        .ensure_dirs()
        .expect("Failed to create data directories");

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            // System tray
            let show = MenuItemBuilder::with_id("show", "Show MWA").build(app)?;
            let quit = MenuItemBuilder::with_id("quit", "Quit").build(app)?;
            let menu = MenuBuilder::new(app).items(&[&show, &quit]).build()?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("MWA - Multi WhatsApp")
                .icon(app.default_window_icon().unwrap().clone())
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        if let Some(win) = app.get_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let tauri::tray::TrayIconEvent::DoubleClick { .. } = event {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                })
                .build(app)?;

            // Close-to-tray behavior for main window
            let main_window = app.get_window("main").unwrap();
            let win_handle = main_window.clone();
            main_window.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = win_handle.hide();
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // WhatsApp multiwebview management
            open_whatsapp_tab,
            switch_whatsapp_tab,
            close_whatsapp_tab,
            hide_all_whatsapp_tabs,
            resize_whatsapp_tabs,
            set_whatsapp_zoom,
            // Tab persistence
            load_tabs,
            save_tabs,
            clear_tabs,
            // Notes
            load_notes,
            save_notes,
            add_note,
            update_note,
            delete_note,
            // Settings
            load_settings,
            save_settings,
            set_lock_password,
            load_floating,
            save_floating,
            // Lockscreen
            verify_password,
            is_lockscreen_enabled,
            // Backup
            export_backup,
            import_backup,
            reset_all_data,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{hash_password, validate_tab_id, validate_tabs, Tab};
    use argon2::{
        password_hash::{PasswordHash, PasswordVerifier as _},
        Argon2,
    };

    #[test]
    fn account_ids_are_safe_session_directory_names() {
        assert!(validate_tab_id("wa_0123456789abcdef0123456789abcdef").is_ok());
        for id in [
            "../wa_bad",
            "wa_../escape",
            "wa_",
            "whatsapp1",
            "wa_abc\\def",
        ] {
            assert!(validate_tab_id(id).is_err(), "accepted {id}");
        }
    }

    #[test]
    fn tab_list_rejects_duplicate_ids() {
        let tab = Tab {
            id: "wa_abc123".into(),
            title: "Work".into(),
            url: "https://web.whatsapp.com".into(),
        };
        assert!(validate_tabs(&[tab.clone(), tab]).is_err());
    }

    #[test]
    fn lock_password_is_hashed_and_verifiable() {
        let password = "CorrectHorse7";
        let hash = hash_password(password).unwrap();
        assert_ne!(hash, password);
        let parsed = PasswordHash::new(&hash).unwrap();
        assert!(Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok());
        assert!(Argon2::default()
            .verify_password(b"wrong", &parsed)
            .is_err());
    }
}
