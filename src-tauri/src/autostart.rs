// Quan ly khoi dong cung Windows qua Registry HKCU Run (khong can quyen Admin, khong dung unsafe)
use std::path::Path;

use planflow_building_blocks_domain::DomainResult;

#[cfg(target_os = "windows")]
const RUN_KEY_PATH: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
#[cfg(target_os = "windows")]
const VALUE_NAME: &str = "PlanFlow";
#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Tao chuoi lenh khoi dong kem co --minimized (bo tien to verbatim \\?\ cua Windows neu co)
pub fn format_run_command(exe_path: &Path) -> String {
    let raw = exe_path.to_string_lossy();
    let cleaned = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    format!("\"{cleaned}\" --minimized")
}

/// Kiem tra output cua `reg query` co chua entry REG_SZ dung ten value_name hay khong
pub fn parse_reg_query_has_value(stdout: &str, value_name: &str) -> bool {
    stdout.lines().any(|line| {
        let trimmed = line.trim();
        let Some(first_token) = trimmed.split_whitespace().next() else {
            return false;
        };
        first_token.eq_ignore_ascii_case(value_name) && trimmed.contains("REG_SZ")
    })
}

#[cfg(target_os = "windows")]
pub fn is_autostart_enabled() -> bool {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let Ok(output) = Command::new("reg")
        .args(["query", RUN_KEY_PATH, "/v", VALUE_NAME])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    else {
        return false;
    };

    if !output.status.success() {
        return false;
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    parse_reg_query_has_value(&stdout, VALUE_NAME)
}

#[cfg(not(target_os = "windows"))]
pub fn is_autostart_enabled() -> bool {
    false
}

#[cfg(target_os = "windows")]
pub fn set_autostart_enabled(enabled: bool) -> DomainResult<()> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    use planflow_building_blocks_domain::DomainError;

    if enabled {
        let exe_path = std::env::current_exe().map_err(|err| {
            DomainError::unexpected(
                "AUTOSTART_EXE_PATH",
                format!("Khong xac dinh duoc duong dan ung dung: {err}"),
            )
        })?;
        let cmd_value = format_run_command(&exe_path);
        let output = Command::new("reg")
            .args([
                "add",
                RUN_KEY_PATH,
                "/v",
                VALUE_NAME,
                "/t",
                "REG_SZ",
                "/d",
                &cmd_value,
                "/f",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|err| {
                DomainError::unexpected(
                    "AUTOSTART_REG_ADD",
                    format!("Khong goi duoc reg.exe: {err}"),
                )
            })?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(DomainError::unexpected(
                "AUTOSTART_REG_ADD",
                format!("Khong bat duoc khoi dong cung Windows: {}", stderr.trim()),
            ));
        }
        return Ok(());
    }

    if !is_autostart_enabled() {
        return Ok(());
    }

    let output = Command::new("reg")
        .args(["delete", RUN_KEY_PATH, "/v", VALUE_NAME, "/f"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|err| {
            DomainError::unexpected(
                "AUTOSTART_REG_DELETE",
                format!("Khong goi duoc reg.exe: {err}"),
            )
        })?;
    if !output.status.success() && is_autostart_enabled() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(DomainError::unexpected(
            "AUTOSTART_REG_DELETE",
            format!("Khong tat duoc khoi dong cung Windows: {}", stderr.trim()),
        ));
    }
    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn set_autostart_enabled(_enabled: bool) -> DomainResult<()> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;

    #[test]
    fn format_run_command_quotes_path_and_strips_verbatim_prefix() {
        let plain = Path::new(r"C:\Users\Student\AppData\Local\PlanFlow\PlanFlow.exe");
        assert_eq!(
            format_run_command(plain),
            r#""C:\Users\Student\AppData\Local\PlanFlow\PlanFlow.exe" --minimized"#
        );

        let verbatim = Path::new(r"\\?\F:\Program Files\PlanFlow\PlanFlow.exe");
        assert_eq!(
            format_run_command(verbatim),
            r#""F:\Program Files\PlanFlow\PlanFlow.exe" --minimized"#
        );
    }

    #[test]
    fn parse_reg_query_detects_planflow_entry_accurately() {
        let hit = "\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\r\n    PlanFlow    REG_SZ    \"C:\\App\\PlanFlow.exe\" --minimized\r\n";
        assert!(parse_reg_query_has_value(hit, "PlanFlow"));

        let miss = "\r\nHKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\r\n    PlanFlowHelper    REG_SZ    \"C:\\App\\Helper.exe\"\r\n";
        assert!(!parse_reg_query_has_value(miss, "PlanFlow"));
        assert!(!parse_reg_query_has_value("", "PlanFlow"));
    }
}
