import { SystemMetrics } from "../types";

export function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

let simCpu = 18;
let simGpu = 14;
let simRam = 36;
let simDisk = 64;
let simDown = 128;
let simUp = 42;
let simPing = 58;

export async function fetchSystemMetrics(): Promise<SystemMetrics> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      return await invoke<SystemMetrics>("get_system_metrics");
    } catch {
      // fallback below
    }
  }

  // Smooth simulated telemetry for browser preview
  const drift = (v: number, min: number, max: number, step: number) =>
    Math.min(max, Math.max(min, v + (Math.random() - 0.5) * step));

  simCpu = drift(simCpu, 6, 78, 8);
  simGpu = drift(simGpu, 4, 65, 9);
  simRam = drift(simRam, 28, 72, 2);
  simDisk = drift(simDisk, 62, 66, 0.2);
  simDown = drift(simDown, 12, 920, 140);
  simUp = drift(simUp, 8, 280, 60);
  simPing = drift(simPing, 24, 118, 12);

  return {
    cpu: Math.round(simCpu),
    gpu: Math.round(simGpu),
    ram: Math.round(simRam),
    disk: Math.round(simDisk),
    downloadKbps: Math.round(simDown * 10) / 10,
    uploadKbps: Math.round(simUp * 10) / 10,
    pingMs: Math.round(simPing),
  };
}

export async function readClipboardSafe(): Promise<string | null> {
  if (isTauriEnv()) {
    try {
      const { readText } = await import("@tauri-apps/plugin-clipboard-manager");
      const text = await readText();
      return text && text.trim() ? text.trim() : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function writeClipboardSafe(text: string): Promise<boolean> {
  if (isTauriEnv()) {
    try {
      const { writeText } = await import("@tauri-apps/plugin-clipboard-manager");
      await writeText(text);
      return true;
    } catch {
      // fallback
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function setAutoStartSafe(enabled: boolean): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("set_autostart_enabled", { enabled });
    return;
  } catch {
    // fall through to plugin API
  }
  try {
    const { enable, disable } = await import("@tauri-apps/plugin-autostart");
    if (enabled) await enable();
    else await disable();
  } catch {
    // ignore if unavailable
  }
}

export async function syncAutoStartSafe(enabled: boolean): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("sync_autostart_on_boot", { enabled });
  } catch {
    // ignore if unavailable
  }
}

export type WindowMode = "notch" | "collapsed" | "expanded" | "welcome" | "modal";

export async function quitAppSafe(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("quit_app");
  } catch {
    // ignore
  }
}

export async function openExternalUrlSafe(url: string): Promise<void> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_external_url", { url });
      return;
    } catch {
      // fall through
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function setWindowModeSafe(mode: WindowMode): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("set_window_mode", { mode });
  } catch {
    // ignore in browser preview
  }
}

export async function updateHitRectSafe(
  left: number,
  top: number,
  right: number,
  bottom: number
): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("update_hit_rect", { left, top, right, bottom });
  } catch {
    // ignore in browser preview
  }
}

export async function startWindowDragSafe(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().startDragging();
  } catch {
    // ignore
  }
}

export interface NotchPositionInfo {
  isCustom: boolean;
  isDetached: boolean;
}

export async function startNotchMoveSafe(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("start_notch_move");
  } catch {
    // ignore
  }
}

export async function resetNotchPositionSafe(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("reset_notch_position");
  } catch {
    // ignore
  }
}

export async function getNotchPositionInfoSafe(): Promise<NotchPositionInfo> {
  if (!isTauriEnv()) return { isCustom: false, isDetached: false };
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<NotchPositionInfo>("get_notch_position_info");
  } catch {
    return { isCustom: false, isDetached: false };
  }
}

export async function resizeNotchWindow(expanded: boolean): Promise<void> {
  await setWindowModeSafe(expanded ? "expanded" : "collapsed");
}

export async function registerGlobalShortcutSafe(shortcut: string): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("register_toggle_shortcut", { shortcut });
  } catch {
    // ignore if unsupported or busy
  }
}

export interface UpdateCheckResult {
  available: boolean;
  version?: string;
  body?: string;
  install?: () => Promise<void>;
}

export async function checkForUpdatesSafe(): Promise<UpdateCheckResult> {
  if (!isTauriEnv()) {
    return { available: false };
  }
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return { available: false };
    return {
      available: true,
      version: update.version,
      body: update.body,
      install: async () => {
        await update.downloadAndInstall();
        const { relaunch } = await import("@tauri-apps/plugin-process");
        await relaunch();
      },
    };
  } catch {
    return { available: false };
  }
}

export async function sendNativeNotificationSafe(
  title: string,
  body: string
): Promise<void> {
  if (isTauriEnv()) {
    try {
      const { sendNotification, isPermissionGranted, requestPermission } =
        await import("@tauri-apps/plugin-notification");
      let granted = await isPermissionGranted();
      if (!granted) {
        granted = (await requestPermission()) === "granted";
      }
      if (granted) {
        sendNotification({ title, body });
      }
      return;
    } catch {
      // fall through
    }
  }
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(title, { body });
    } catch {
      // ignore
    }
  }
}

export function playSoftAdhan(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Gentle melodic 4-note Hijaz-inspired soft chime (respectful offline adhan cue)
    const notes: Array<[number, number, number]> = [
      [293.66, 0.0, 0.65],  // D4
      [349.23, 0.52, 0.55], // F4
      [329.63, 0.98, 0.55], // E4
      [293.66, 1.48, 0.95], // D4
    ];

    for (const [freq, offset, dur] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.085, now + offset + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.03);
    }
  } catch {
    // ignore audio block
  }
}

export function playSoftChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Gentle acoustic raindrop "plip" (upward pitch sweep mimics a water bubble)
    const triggerDrop = (start: number, fStart: number, fEnd: number, peak: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(fStart, start);
      osc.frequency.exponentialRampToValueAtTime(fEnd, start + dur * 0.65);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    // Primary soft raindrop + subtle echo ripple
    triggerDrop(now, 440, 1180, 0.14, 0.14);
    triggerDrop(now + 0.11, 560, 1320, 0.055, 0.12);
  } catch {
    // ignore audio block
  }
}
