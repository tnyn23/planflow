#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use toml::Value;

// Tap crate ha tang / framework bi cam tuyet doi trong lop Application
const FORBIDDEN_APPLICATION_DEPS: &[&str] = &[
    "rusqlite",
    "sqlx",
    "diesel",
    "sea-orm",
    "tauri",
    "axum",
    "actix-web",
    "reqwest",
    "ureq",
    "keyring",
    "windows-sys",
    "planflow-building-blocks-sqlite",
];

#[derive(Debug, Clone, PartialEq, Eq)]
enum CrateRole {
    BuildingBlocksDomain,
    BuildingBlocksSqlite,
    ModuleDomain(String),
    ModuleApplication(String),
    ModuleInfrastructure(String),
    Host,
    Other,
}

#[derive(Debug)]
struct CrateManifest {
    package_name: String,
    role: CrateRole,
    dependencies: Vec<String>,
}

fn classify_role(rel_path: &str) -> CrateRole {
    if rel_path == "crates/building_blocks/domain/Cargo.toml" {
        return CrateRole::BuildingBlocksDomain;
    }
    if rel_path == "crates/building_blocks/sqlite/Cargo.toml" {
        return CrateRole::BuildingBlocksSqlite;
    }
    if rel_path == "src-tauri/Cargo.toml" || rel_path.starts_with("crates/host/") {
        return CrateRole::Host;
    }
    if let Some(rest) = rel_path.strip_prefix("crates/modules/") {
        let parts: Vec<&str> = rest.split('/').collect();
        if parts.len() == 3 && parts[2] == "Cargo.toml" {
            let module = parts[0].to_string();
            return match parts[1] {
                "domain" => CrateRole::ModuleDomain(module),
                "application" => CrateRole::ModuleApplication(module),
                "infrastructure" => CrateRole::ModuleInfrastructure(module),
                _ => CrateRole::Other,
            };
        }
    }
    CrateRole::Other
}

fn workspace_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .and_then(Path::parent)
        .expect("architecture_tests must sit at <workspace>/tests/architecture_tests")
        .to_path_buf()
}

fn collect_manifests(dir: &Path, root: &Path, out: &mut Vec<CrateManifest>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if matches!(name, "target" | "node_modules" | ".git") {
                continue;
            }
            collect_manifests(&path, root, out);
        } else if path.file_name().and_then(|n| n.to_str()) == Some("Cargo.toml") {
            let content = fs::read_to_string(&path).expect("read Cargo.toml");
            let parsed: Value = toml::from_str(&content).expect("parse Cargo.toml");
            let Some(package_name) = parsed
                .get("package")
                .and_then(|p| p.get("name"))
                .and_then(Value::as_str)
            else {
                continue;
            };
            let dependencies = parsed
                .get("dependencies")
                .and_then(Value::as_table)
                .map(|t| t.keys().cloned().collect::<Vec<_>>())
                .unwrap_or_default();
            let rel_path = path
                .strip_prefix(root)
                .expect("strip workspace prefix")
                .to_string_lossy()
                .replace('\\', "/");

            out.push(CrateManifest {
                package_name: package_name.to_string(),
                role: classify_role(&rel_path),
                dependencies,
            });
        }
    }
}

fn load_crate_manifests() -> (Vec<CrateManifest>, HashMap<String, CrateRole>) {
    let root = workspace_root();
    let mut manifests = Vec::new();
    collect_manifests(&root.join("crates"), &root, &mut manifests);
    let tauri_manifest = root.join("src-tauri");
    if tauri_manifest.exists() {
        collect_manifests(&tauri_manifest, &root, &mut manifests);
    }
    assert!(
        !manifests.is_empty(),
        "Expected crate manifests under crates/"
    );
    let roles_by_pkg = manifests
        .iter()
        .map(|m| (m.package_name.clone(), m.role.clone()))
        .collect();
    (manifests, roles_by_pkg)
}

// Traceability: ADR-0001, NFR-006, TC-001
#[test]
fn domain_crates_must_have_zero_external_dependencies() {
    let (manifests, roles_by_pkg) = load_crate_manifests();
    for manifest in &manifests {
        match &manifest.role {
            CrateRole::BuildingBlocksDomain => {
                assert!(
                    manifest.dependencies.is_empty(),
                    "building_blocks/domain '{}' must have 0 dependencies, found: {:?}",
                    manifest.package_name,
                    manifest.dependencies
                );
            }
            CrateRole::ModuleDomain(_) => {
                for dep in &manifest.dependencies {
                    assert_eq!(
                        roles_by_pkg.get(dep),
                        Some(&CrateRole::BuildingBlocksDomain),
                        "Domain crate '{}' may only depend on building_blocks/domain, found '{}'",
                        manifest.package_name,
                        dep
                    );
                }
            }
            _ => {}
        }
    }
}

// Traceability: ADR-0001, NFR-006, TC-001
#[test]
fn application_crates_must_not_depend_on_infrastructure_or_frameworks() {
    let (manifests, roles_by_pkg) = load_crate_manifests();
    for manifest in &manifests {
        if let CrateRole::ModuleApplication(_) = &manifest.role {
            for dep in &manifest.dependencies {
                assert!(
                    !FORBIDDEN_APPLICATION_DEPS.contains(&dep.as_str()),
                    "Application crate '{}' must not depend on forbidden crate '{}'",
                    manifest.package_name,
                    dep
                );
                assert!(
                    !matches!(
                        roles_by_pkg.get(dep),
                        Some(CrateRole::ModuleInfrastructure(_) | CrateRole::BuildingBlocksSqlite)
                    ),
                    "Application crate '{}' must not depend on infrastructure crate '{}'",
                    manifest.package_name,
                    dep
                );
            }
        }
    }
}

// Traceability: ADR-0001, NFR-006, TC-001
#[test]
fn modules_must_not_reference_other_modules_internal_crates_or_host() {
    let (manifests, roles_by_pkg) = load_crate_manifests();
    for manifest in &manifests {
        let current_module = match &manifest.role {
            CrateRole::ModuleDomain(m)
            | CrateRole::ModuleApplication(m)
            | CrateRole::ModuleInfrastructure(m) => m,
            _ => continue,
        };

        for dep in &manifest.dependencies {
            match roles_by_pkg.get(dep) {
                Some(CrateRole::Host) => {
                    panic!(
                        "Module crate '{}' must never depend on host crate '{}'",
                        manifest.package_name, dep
                    );
                }
                Some(CrateRole::ModuleDomain(other))
                | Some(CrateRole::ModuleInfrastructure(other))
                    if other != current_module =>
                {
                    panic!(
                        "Module '{}' crate '{}' illegally depends on module '{}' internal crate '{}'. Use its ModuleApi trait instead.",
                        current_module, manifest.package_name, other, dep
                    );
                }
                _ => {}
            }
        }
    }
}
