use serde::Serialize;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use sysinfo::{Disks, Networks, System};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Emitter, LogicalPosition, LogicalSize, Manager, State,
};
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

struct MonitorState {
    sys: Mutex<System>,
    networks: Mutex<Networks>,
    disks: Mutex<Disks>,
    last_net_sample: Mutex<(Instant, u64, u64)>,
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

#[tauri::command]
fn set_window_mode(
    app: tauri::AppHandle,
    mode: String,
    custom_x: Option<f64>,
    custom_y: Option<f64>,
) {
    if let Some(window) = app.get_webview_window("main") {
        let target = match mode.as_str() {
            "modal" => {
                center_window_middle(&window, 560.0, 640.0);
                return;
            }
            "welcome" => {
                center_window_middle(&window, 440.0, 440.0);
                return;
            }
            "expanded" => (620.0_f64, 340.0_f64),
            _ => (420.0_f64, 88.0_f64),
        };

        let (w, h) = target;
        let _ = window.set_size(LogicalSize::new(w, h));

        if let (Some(cx), Some(cy)) = (custom_x, custom_y) {
            // cx is saved as the HORIZONTAL CENTER so collapsing/expanding never jumps sideways!
            let x = (cx - w / 2.0).max(0.0);
            let y = cy.max(0.0);
            let _ = window.set_position(LogicalPosition::new(x, y));
        } else {
            center_window_top(&window, w, h);
        }
    }
}

#[tauri::command]
fn get_window_center(app: tauri::AppHandle) -> Option<(f64, f64)> {
    let window = app.get_webview_window("main")?;
    let scale = window.current_monitor().ok()??.scale_factor();
    let pos = window.outer_position().ok()?;
    let size = window.outer_size().ok()?;
    let center_x = (pos.x as f64 + size.width as f64 / 2.0) / scale;
    let top_y = (pos.y as f64) / scale;
    Some((center_x, top_y))
}

#[tauri::command]
fn set_notch_expanded(app: tauri::AppHandle, expanded: bool) {
    let mode = if expanded { "expanded" } else { "collapsed" }.to_string();
    set_window_mode(app, mode, None, None);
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

    // Lightweight TCP connect latency probe to Cloudflare DNS (1.1.1.1:443)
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

    tauri::Builder::default()
        .manage(monitor_state)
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
            get_window_center,
            open_external_url,
            register_toggle_shortcut
        ])
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                center_window_middle(&window, 440.0, 440.0);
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
                            center_window_top(&w, 560.0, 68.0);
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
