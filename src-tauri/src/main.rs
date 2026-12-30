// Khong hien cua so console phu tren Windows o ban release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    planflow_lib::run();
}
