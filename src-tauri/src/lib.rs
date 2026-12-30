use serde::Serialize;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::{Duration, Instant};
use sysinfo::{Disks, Networks, System};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, LogicalPosition, LogicalSize, Manager, State,
};
#[cfg(not(debug_assertions))]
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMetrics {
    pub cpu: u32,
    pub gpu: u32,
    pub ram: u32,
    pub disk: u32,
    pub download_kbps: f64,
    pub upload_kbps: f64,
    pub ping_ms: u32,
}

#[derive(Clone, Copy)]
struct HitRect {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

#[derive(Clone, Copy, serde::Deserialize, Serialize)]
struct SavedPos {
    x: i32,
    y: i32,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct NotchPositionInfo {
    is_custom: bool,
    is_detached: bool,
}

struct ClickThroughState {
    modal_open: AtomicBool,
    dragging: AtomicBool,
    hit_rect: Mutex<HitRect>,
    saved_pos: Mutex<Option<SavedPos>>,
}

struct MonitorState {
    sys: Mutex<System>,
    networks: Mutex<Networks>,
    disks: Mutex<Disks>,
    last_net_sample: Mutex<(Instant, u64, u64)>,
}

const NOTCH_WIN_W: f64 = 720.0;
const NOTCH_WIN_H: f64 = 400.0;

#[cfg(windows)]
fn get_cursor_physical_pos() -> Option<(f64, f64)> {
    #[repr(C)]
    struct POINT {
        x: i32,
        y: i32,
    }
    extern "system" {
        fn GetCursorPos(lp_point: *mut POINT) -> i32;
    }
    let mut pt = POINT { x: 0, y: 0 };
    unsafe {
        if GetCursorPos(&mut pt) != 0 {
            Some((pt.x as f64, pt.y as f64))
        } else {
            None
        }
    }
}

#[cfg(windows)]
fn is_left_mouse_down() -> bool {
    extern "system" {
        fn GetAsyncKeyState(v_key: i32) -> i16;
    }
    const VK_LBUTTON: i32 = 0x01;
    unsafe { (GetAsyncKeyState(VK_LBUTTON) as u16) & 0x8000 != 0 }
}

fn notch_position_file(app: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join("notch_position.json"))
}

fn load_saved_pos(app: &tauri::AppHandle) -> Option<SavedPos> {
    let path = notch_position_file(app)?;
    let raw = std::fs::read_to_string(path).ok()?;
    serde_json::from_str::<SavedPos>(&raw).ok()
}

fn persist_saved_pos(app: &tauri::AppHandle, pos: Option<SavedPos>) {
    if let Some(path) = notch_position_file(app) {
        if let Some(p) = pos {
            if let Some(parent) = path.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            if let Ok(json) = serde_json::to_string(&p) {
                let _ = std::fs::write(path, json);
            }
        } else {
            let _ = std::fs::remove_file(path);
        }
    }
}

fn position_info_for_window(
    window: &tauri::WebviewWindow,
    saved: Option<SavedPos>,
) -> NotchPositionInfo {
    let Some(p) = saved else {
        return NotchPositionInfo {
            is_custom: false,
            is_detached: false,
        };
    };
    let (top_y, scale) = window
        .current_monitor()
        .ok()
        .flatten()
        .map(|m| (m.position().y, m.scale_factor()))
        .unwrap_or((0, 1.0));
    NotchPositionInfo {
        is_custom: true,
        is_detached: (p.y - top_y) as f64 > 6.0 * scale,
    }
}

fn clamp_notch_pos_to_monitors(window: &tauri::WebviewWindow, x: i32, y: i32) -> (i32, i32) {
    let scale = window.scale_factor().unwrap_or(1.0);
    let win_w = (NOTCH_WIN_W * scale).round() as i32;
    let half_pill = (120.0 * scale).round() as i32;
    let min_visible_h = (56.0 * scale).round() as i32;

    if let Ok(monitors) = window.available_monitors() {
        if !monitors.is_empty() {
            let mut min_x = i32::MAX;
            let mut max_x = i32::MIN;
            let mut min_y = i32::MAX;
            let mut max_y = i32::MIN;
            for m in monitors {
                let mp = m.position();
                let ms = m.size();
                min_x = min_x.min(mp.x);
                max_x = max_x.max(mp.x + ms.width as i32);
                min_y = min_y.min(mp.y);
                max_y = max_y.max(mp.y + ms.height as i32);
            }
            let clamped_min_x = min_x - (win_w / 2 - half_pill);
            let clamped_max_x = max_x - (win_w / 2 + half_pill);
            let clamped_max_y = (max_y - min_visible_h).max(min_y);
            return (
                x.clamp(clamped_min_x, clamped_max_x),
                y.clamp(min_y, clamped_max_y),
            );
        }
    }
    (x, y.max(0))
}

fn place_notch_window(window: &tauri::WebviewWindow, saved: Option<SavedPos>) {
    let _ = window.set_size(LogicalSize::new(NOTCH_WIN_W, NOTCH_WIN_H));
    if let Some(p) = saved {
        let (cx, cy) = clamp_notch_pos_to_monitors(window, p.x, p.y);
        let _ = window.set_position(tauri::PhysicalPosition::new(cx, cy));
    } else {
        center_window_top(window, NOTCH_WIN_W, NOTCH_WIN_H);
    }
}

fn read_gpu_usage() -> u32 {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        if let Ok(output) = std::process::Command::new("nvidia-smi")
            .args(["--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            if output.status.success() {
                if let Ok(s) = String::from_utf8(output.stdout) {
                    if let Some(first) = s.lines().next() {
                        if let Ok(val) = first.trim().parse::<u32>() {
                            return val.min(100);
                        }
                    }
                }
            }
        }
    }
    0
}

fn center_window_top(window: &tauri::WebviewWindow, logical_width: f64, logical_height: f64) {
    let _ = window.set_size(LogicalSize::new(logical_width, logical_height));
    if let Ok(Some(monitor)) = window.current_monitor() {
        let scale = monitor.scale_factor();
        let monitor_w = monitor.size().width as f64 / scale;
        let x = (monitor_w - logical_width) / 2.0;
        let _ = window.set_position(LogicalPosition::new(x, 0.0));
    }
}

fn center_window_middle(window: &tauri::WebviewWindow, logical_width: f64, logical_height: f64) {
    let _ = window.set_size(LogicalSize::new(logical_width, logical_height));
    if let Ok(Some(monitor)) = window.current_monitor() {
        let scale = monitor.scale_factor();
        let monitor_w = monitor.size().width as f64 / scale;
        let monitor_h = monitor.size().height as f64 / scale;
        let x = (monitor_w - logical_width) / 2.0;
        let y = (monitor_h - logical_height) / 2.0;
        let _ = window.set_position(LogicalPosition::new(x, y.max(0.0)));
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("mailto:")) {
        return Err("Unsupported URL scheme".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Called from React whenever the notch's visual bounding box changes (collapsed/expanded/theme/offset).
/// Allows click-through on all empty transparent regions while keeping the OS window 100% stationary!
#[tauri::command]
fn update_hit_rect(
    ct: State<'_, Arc<ClickThroughState>>,
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
) {
    if let Ok(mut rect) = ct.hit_rect.lock() {
        *rect = HitRect {
            left,
            top,
            right,
            bottom,
        };
    }
}

#[tauri::command]
fn set_window_mode(
    app: tauri::AppHandle,
    ct: State<'_, Arc<ClickThroughState>>,
    mode: String,
) {
    if let Some(window) = app.get_webview_window("main") {
        match mode.as_str() {
            "modal" => {
                ct.modal_open.store(true, Ordering::SeqCst);
                let _ = window.set_ignore_cursor_events(false);
                center_window_middle(&window, 560.0, 640.0);
            }
            "welcome" => {
                ct.modal_open.store(true, Ordering::SeqCst);
                let _ = window.set_ignore_cursor_events(false);
                center_window_middle(&window, 440.0, 440.0);
            }
            _ => {
                // Notch stays in ONE stationary fixed window (NEVER resizes on hover/collapse!)
                let was_modal = ct.modal_open.swap(false, Ordering::SeqCst);
                if was_modal {
                    let saved = ct.saved_pos.lock().ok().and_then(|g| *g);
                    place_notch_window(&window, saved);
                }
            }
        }
    }
}

#[tauri::command]
fn get_notch_position_info(
    app: tauri::AppHandle,
    ct: State<'_, Arc<ClickThroughState>>,
) -> NotchPositionInfo {
    let saved = ct.saved_pos.lock().ok().and_then(|g| *g);
    if let Some(window) = app.get_webview_window("main") {
        position_info_for_window(&window, saved)
    } else {
        NotchPositionInfo {
            is_custom: saved.is_some(),
            is_detached: false,
        }
    }
}

#[tauri::command]
fn reset_notch_position(app: tauri::AppHandle, ct: State<'_, Arc<ClickThroughState>>) {
    if let Ok(mut g) = ct.saved_pos.lock() {
        *g = None;
    }
    persist_saved_pos(&app, None);
    if let Some(window) = app.get_webview_window("main") {
        if !ct.modal_open.load(Ordering::Relaxed) {
            center_window_top(&window, NOTCH_WIN_W, NOTCH_WIN_H);
        }
        let _ = app.emit(
            "notch-position-changed",
            NotchPositionInfo {
                is_custom: false,
                is_detached: false,
            },
        );
    }
}

/// Smooth physical-pixel drag loop using GetCursorPos + GetAsyncKeyState.
/// Keeps the OS window at fixed 720x400 size and persists the final spot across restarts!
#[tauri::command]
fn start_notch_move(app: tauri::AppHandle, ct: State<'_, Arc<ClickThroughState>>) {
    #[cfg(windows)]
    {
        if ct.modal_open.load(Ordering::Relaxed) {
            return;
        }
        if ct.dragging.swap(true, Ordering::SeqCst) {
            return;
        }
        let Some(window) = app.get_webview_window("main") else {
            ct.dragging.store(false, Ordering::SeqCst);
            return;
        };
        let (Some((start_cx, start_cy)), Ok(start_pos)) =
            (get_cursor_physical_pos(), window.outer_position())
        else {
            ct.dragging.store(false, Ordering::SeqCst);
            return;
        };

        let _ = window.set_ignore_cursor_events(false);
        let ct_clone = Arc::clone(ct.inner());
        let app_clone = app.clone();

        std::thread::spawn(move || {
            let mut final_x = start_pos.x;
            let mut final_y = start_pos.y;
            let scale = window.scale_factor().unwrap_or(1.0);
            let snap_top_px = (12.0 * scale).round() as i32;

            while is_left_mouse_down() {
                if let Some((cx, cy)) = get_cursor_physical_pos() {
                    let dx = (cx - start_cx).round() as i32;
                    let dy = (cy - start_cy).round() as i32;
                    let (mut nx, mut ny) =
                        clamp_notch_pos_to_monitors(&window, start_pos.x + dx, start_pos.y + dy);

                    // Gentle magnetic snap to the top bezel when brought close
                    if let Ok(Some(mon)) = window.current_monitor() {
                        let top_y = mon.position().y;
                        if (ny - top_y).abs() <= snap_top_px {
                            ny = top_y;
                        }
                        // Gentle magnetic snap to horizontal center near top
                        let center_x = mon.position().x
                            + (mon.size().width as i32 - (NOTCH_WIN_W * scale).round() as i32) / 2;
                        if ny == top_y && (nx - center_x).abs() <= (18.0 * scale).round() as i32 {
                            nx = center_x;
                        }
                    }

                    if nx != final_x || ny != final_y {
                        final_x = nx;
                        final_y = ny;
                        let _ = window.set_position(tauri::PhysicalPosition::new(nx, ny));
                    }
                }
                std::thread::sleep(Duration::from_millis(8));
            }

            // Determine whether it's back at default top-center
            let mut saved_opt = Some(SavedPos {
                x: final_x,
                y: final_y,
            });
            if let Ok(Some(mon)) = window.current_monitor() {
                let top_y = mon.position().y;
                let center_x = mon.position().x
                    + (mon.size().width as i32 - (NOTCH_WIN_W * scale).round() as i32) / 2;
                if final_y == top_y && (final_x - center_x).abs() <= 2 {
                    saved_opt = None;
                }
            }

            if let Ok(mut g) = ct_clone.saved_pos.lock() {
                *g = saved_opt;
            }
            persist_saved_pos(&app_clone, saved_opt);
            ct_clone.dragging.store(false, Ordering::SeqCst);

            let info = position_info_for_window(&window, saved_opt);
            let _ = app_clone.emit("notch-position-changed", info);
        });
    }
    #[cfg(not(windows))]
    {
        let _ = (app, ct);
    }
}

#[tauri::command]
fn set_notch_expanded(_app: tauri::AppHandle, _expanded: bool) {
    // No-op: window stays stationary so CSS transitions run identically to the browser at 60fps+!
}

fn autostart_disabled_marker(app: &tauri::AppHandle) -> Option<std::path::PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join("autostart_disabled"))
}

fn apply_autostart_preference(app: &tauri::AppHandle, enabled: bool) -> Result<(), String> {
    if let Some(marker) = autostart_disabled_marker(app) {
        if let Some(parent) = marker.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        if enabled {
            let _ = std::fs::remove_file(&marker);
        } else {
            let _ = std::fs::write(&marker, b"1");
        }
    }

    // Never register the debug target\debug\noor-notch.exe path in Windows Startup during dev.
    #[cfg(not(debug_assertions))]
    {
        let autolaunch = app.autolaunch();
        if enabled {
            autolaunch.enable().map_err(|e| e.to_string())?;
        } else if autolaunch.is_enabled().unwrap_or(false) {
            autolaunch.disable().map_err(|e| e.to_string())?;
        }
    }
    #[cfg(debug_assertions)]
    {
        let _ = (app, enabled);
    }

    Ok(())
}

#[tauri::command]
fn set_autostart_enabled(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    apply_autostart_preference(&app, enabled)
}

#[tauri::command]
fn sync_autostart_on_boot(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    apply_autostart_preference(&app, enabled)
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
fn register_toggle_shortcut(app: tauri::AppHandle, shortcut: String) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    let trimmed = shortcut.trim();
    if trimmed.is_empty() {
        return Ok(());
    }

    gs.on_shortcut(trimmed, move |handle, _sc, event| {
        if event.state == ShortcutState::Pressed {
            if let Some(window) = handle.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
            let _ = handle.emit("toggle-notch", ());
        }
    })
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_system_metrics(state: State<'_, MonitorState>) -> SystemMetrics {
    let mut sys = state.sys.lock().unwrap();
    sys.refresh_cpu_usage();
    sys.refresh_memory();

    let cpu = sys.global_cpu_usage().round() as u32;
    let total_mem = sys.total_memory().max(1) as f64;
    let used_mem = sys.used_memory() as f64;
    let ram = ((used_mem / total_mem) * 100.0).round() as u32;

    let mut disks = state.disks.lock().unwrap();
    disks.refresh(true);
    let mut total_space: u64 = 0;
    let mut used_space: u64 = 0;
    for d in disks.list() {
        let t = d.total_space();
        let a = d.available_space();
        total_space += t;
        used_space += t.saturating_sub(a);
    }
    let disk = if total_space > 0 {
        ((used_space as f64 / total_space as f64) * 100.0).round() as u32
    } else {
        0
    };

    let mut networks = state.networks.lock().unwrap();
    networks.refresh(true);
    let mut total_rx: u64 = 0;
    let mut total_tx: u64 = 0;
    for (_name, data) in networks.list() {
        total_rx += data.total_received();
        total_tx += data.total_transmitted();
    }

    let mut last = state.last_net_sample.lock().unwrap();
    let elapsed = last.0.elapsed().as_secs_f64().max(0.2);
    let rx_delta = total_rx.saturating_sub(last.1) as f64;
    let tx_delta = total_tx.saturating_sub(last.2) as f64;
    *last = (Instant::now(), total_rx, total_tx);

    let download_kbps = ((rx_delta / 1024.0) / elapsed * 10.0).round() / 10.0;
    let upload_kbps = ((tx_delta / 1024.0) / elapsed * 10.0).round() / 10.0;

    let ping_ms = match std::net::TcpStream::connect_timeout(
        &"1.1.1.1:443".parse().unwrap(),
        Duration::from_millis(800),
    ) {
        Ok(_) => {
            let start = Instant::now();
            let _ = std::net::TcpStream::connect_timeout(
                &"1.1.1.1:443".parse().unwrap(),
                Duration::from_millis(800),
            );
            start.elapsed().as_millis() as u32
        }
        Err(_) => 0,
    };

    SystemMetrics {
        cpu: cpu.min(100),
        gpu: read_gpu_usage(),
        ram: ram.min(100),
        disk: disk.min(100),
        download_kbps,
        upload_kbps,
        ping_ms,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut sys = System::new_all();
    sys.refresh_all();
    let networks = Networks::new_with_refreshed_list();
    let disks = Disks::new_with_refreshed_list();

    let mut init_rx = 0u64;
    let mut init_tx = 0u64;
    for (_n, d) in networks.list() {
        init_rx += d.total_received();
        init_tx += d.total_transmitted();
    }

    let monitor_state = MonitorState {
        sys: Mutex::new(sys),
        networks: Mutex::new(networks),
        disks: Mutex::new(disks),
        last_net_sample: Mutex::new((Instant::now(), init_rx, init_tx)),
    };

    let ct_state = Arc::new(ClickThroughState {
        modal_open: AtomicBool::new(true),
        dragging: AtomicBool::new(false),
        hit_rect: Mutex::new(HitRect {
            left: 180.0,
            top: 0.0,
            right: 540.0,
            bottom: 48.0,
        }),
        saved_pos: Mutex::new(None),
    });

    let ct_for_thread = Arc::clone(&ct_state);

    tauri::Builder::default()
        .manage(monitor_state)
        .manage(ct_state)
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            get_system_metrics,
            set_notch_expanded,
            set_window_mode,
            update_hit_rect,
            start_notch_move,
            reset_notch_position,
            get_notch_position_info,
            open_external_url,
            set_autostart_enabled,
            sync_autostart_on_boot,
            quit_app,
            register_toggle_shortcut
        ])
        .setup(move |app| {
            // Enable Windows Startup automatically on first/normal release launches unless user turned it off.
            #[cfg(not(debug_assertions))]
            {
                let disabled = autostart_disabled_marker(app.handle())
                    .map(|p| p.exists())
                    .unwrap_or(false);
                if !disabled {
                    let _ = app.autolaunch().enable();
                }
            }

            // Restore saved notch position from previous session (if still on a valid monitor)
            if let Some(saved) = load_saved_pos(app.handle()) {
                if let Some(ct_state_ref) = app.try_state::<Arc<ClickThroughState>>() {
                    if let Ok(mut g) = ct_state_ref.saved_pos.lock() {
                        *g = Some(saved);
                    }
                }
            }

            if let Some(window) = app.get_webview_window("main") {
                center_window_middle(&window, 440.0, 440.0);

                // Spawn ultra-lightweight 60Hz cursor hit-test thread for seamless click-through on Windows
                #[cfg(windows)]
                {
                    let win_clone = window.clone();
                    let ct_clone = Arc::clone(&ct_for_thread);
                    std::thread::spawn(move || {
                        let mut last_ignored = false;
                        loop {
                            std::thread::sleep(Duration::from_millis(16));
                            if ct_clone.modal_open.load(Ordering::Relaxed)
                                || ct_clone.dragging.load(Ordering::Relaxed)
                            {
                                if last_ignored {
                                    let _ = win_clone.set_ignore_cursor_events(false);
                                    last_ignored = false;
                                }
                                continue;
                            }

                            if let (Some((cx, cy)), Ok(pos), Ok(Some(mon))) = (
                                get_cursor_physical_pos(),
                                win_clone.outer_position(),
                                win_clone.current_monitor(),
                            ) {
                                let scale = mon.scale_factor();
                                let local_x = (cx - pos.x as f64) / scale;
                                let local_y = (cy - pos.y as f64) / scale;

                                let inside = if let Ok(r) = ct_clone.hit_rect.lock() {
                                    // Small 10px padding around notch so edges & concave ears catch smoothly
                                    local_x >= (r.left - 18.0)
                                        && local_x <= (r.right + 18.0)
                                        && local_y >= (r.top - 4.0)
                                        && local_y <= (r.bottom + 8.0)
                                } else {
                                    true
                                };

                                let should_ignore = !inside;
                                if should_ignore != last_ignored {
                                    let _ = win_clone.set_ignore_cursor_events(should_ignore);
                                    last_ignored = should_ignore;
                                }
                            }
                        }
                    });
                }
            }

            let show_i = MenuItem::with_id(app, "show", "إظهار النوتش", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "خروج", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Noor Notch")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let saved = app
                                .try_state::<Arc<ClickThroughState>>()
                                .and_then(|ct| ct.saved_pos.lock().ok().and_then(|g| *g));
                            place_notch_window(&w, saved);
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Noor Notch");
}
