// Phat hien cu chi giu Ctrl + Keo chuot toan Windows (kieu Filee) va bat cua so Vong tron Donut tai con tro
use std::sync::atomic::Ordering;
use std::time::Duration;

use tauri::{Emitter, Manager, PhysicalPosition};

use crate::state::AppState;

const DRAG_THRESHOLD_SQ: i64 = 22 * 22;
const DONUT_LOGICAL_SIZE: f64 = 340.0;

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct CtrlDragTracker {
    pub was_down: bool,
    pub start_x: i32,
    pub start_y: i32,
    pub donut_shown: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TriggerAction {
    None,
    ShowAt(i32, i32),
    MouseReleased,
}

// Ham thuan de kiem thu logic cu chi giu Ctrl + keo chuot >= 22px (tranh nham voi click thuong)
pub fn evaluate_ctrl_drag_step(
    tracker: &mut CtrlDragTracker,
    enabled: bool,
    left_down: bool,
    ctrl_down: bool,
    cur_x: i32,
    cur_y: i32,
) -> TriggerAction {
    if !enabled {
        tracker.was_down = left_down;
        tracker.donut_shown = false;
        return TriggerAction::None;
    }

    let mut action = TriggerAction::None;

    if left_down && !tracker.was_down {
        tracker.start_x = cur_x;
        tracker.start_y = cur_y;
        tracker.donut_shown = false;
    } else if left_down && tracker.was_down {
        if ctrl_down && !tracker.donut_shown {
            let dx = i64::from(cur_x) - i64::from(tracker.start_x);
            let dy = i64::from(cur_y) - i64::from(tracker.start_y);
            if dx * dx + dy * dy >= DRAG_THRESHOLD_SQ {
                tracker.donut_shown = true;
                action = TriggerAction::ShowAt(cur_x, cur_y);
            }
        }
    } else if !left_down && tracker.was_down && tracker.donut_shown {
        tracker.donut_shown = false;
        action = TriggerAction::MouseReleased;
    }

    tracker.was_down = left_down;
    action
}

pub fn show_donut_at_cursor(app: &tauri::AppHandle, cursor_x: i32, cursor_y: i32) {
    let Some(win) = app.get_webview_window("donut-overlay") else {
        return;
    };
    let scale = win.scale_factor().unwrap_or(1.0);
    #[allow(clippy::cast_possible_truncation)]
    let phys_size = (DONUT_LOGICAL_SIZE * scale).round() as i32;
    let target_x = (cursor_x - phys_size / 2).max(0);
    let target_y = (cursor_y - phys_size / 2).max(0);

    let _ = win.set_position(PhysicalPosition::new(target_x, target_y));
    let _ = win.set_always_on_top(true);
    let _ = win.show();
    let _ = app.emit("planflow:donut-opened", ());
}

pub fn toggle_donut_center(app: &tauri::AppHandle) {
    let Some(win) = app.get_webview_window("donut-overlay") else {
        return;
    };
    if win.is_visible().unwrap_or(false) {
        let _ = win.hide();
    } else {
        let _ = win.center();
        let _ = win.set_always_on_top(true);
        let _ = win.show();
        let _ = app.emit("planflow:donut-opened", ());
    }
}

#[cfg(target_os = "windows")]
pub fn spawn_donut_trigger_loop(app_handle: tauri::AppHandle) {
    use device_query::{DeviceQuery, DeviceState, Keycode};

    std::thread::spawn(move || {
        let device = DeviceState::new();
        let mut tracker = CtrlDragTracker::default();

        loop {
            let enabled = app_handle
                .try_state::<AppState>()
                .map(|s| s.ctrl_drag_donut.load(Ordering::Relaxed))
                .unwrap_or(false);

            let mouse = device.get_mouse();
            let left_down = mouse.button_pressed.get(1).copied().unwrap_or(false);
            let keys = device.get_keys();
            let ctrl_down = keys
                .iter()
                .any(|k| matches!(k, Keycode::LControl | Keycode::RControl));
            let (cur_x, cur_y) = mouse.coords;

            match evaluate_ctrl_drag_step(&mut tracker, enabled, left_down, ctrl_down, cur_x, cur_y)
            {
                TriggerAction::ShowAt(x, y) => {
                    show_donut_at_cursor(&app_handle, x, y);
                }
                TriggerAction::MouseReleased => {
                    let handle = app_handle.clone();
                    std::thread::spawn(move || {
                        std::thread::sleep(Duration::from_millis(420));
                        let busy = handle
                            .try_state::<AppState>()
                            .map(|s| s.donut_busy.load(Ordering::Relaxed))
                            .unwrap_or(false);
                        if !busy {
                            let _ = handle.emit("planflow:donut-auto-hide", ());
                        }
                    });
                }
                TriggerAction::None => {}
            }

            std::thread::sleep(Duration::from_millis(30));
        }
    });
}

#[cfg(not(target_os = "windows"))]
pub fn spawn_donut_trigger_loop(_app_handle: tauri::AppHandle) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normal_click_or_drag_without_ctrl_does_not_trigger() {
        let mut tr = CtrlDragTracker::default();
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, true, false, 100, 100),
            TriggerAction::None
        );
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, true, false, 200, 200),
            TriggerAction::None
        );
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, false, false, 200, 200),
            TriggerAction::None
        );
    }

    #[test]
    fn ctrl_drag_past_threshold_shows_and_release_emits_event() {
        let mut tr = CtrlDragTracker::default();
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, true, true, 100, 100),
            TriggerAction::None
        );
        // Keo it hon 22px -> chua kich hoat
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, true, true, 110, 110),
            TriggerAction::None
        );
        // Keo vuot 22px -> hien Donut dung tai (140, 130)
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, true, true, 140, 130),
            TriggerAction::ShowAt(140, 130)
        );
        // Giu tiep khong phat lap
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, true, true, 180, 160),
            TriggerAction::None
        );
        // Nha chuot -> MouseReleased
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, true, false, true, 180, 160),
            TriggerAction::MouseReleased
        );
    }

    #[test]
    fn disabled_flag_suppresses_trigger() {
        let mut tr = CtrlDragTracker::default();
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, false, true, true, 100, 100),
            TriggerAction::None
        );
        assert_eq!(
            evaluate_ctrl_drag_step(&mut tr, false, true, true, 300, 300),
            TriggerAction::None
        );
    }
}
