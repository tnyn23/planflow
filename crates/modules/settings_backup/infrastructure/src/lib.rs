// Lop Infrastructure module SettingsBackup: SQLite app_settings + Windows Credential Manager (keyring)
use std::collections::HashMap;
use std::sync::Mutex;

use keyring::Entry;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};

use planflow_building_blocks_domain::{DomainError, DomainResult};
use planflow_building_blocks_sqlite::SharedSqliteDb;
use planflow_settings_backup_domain::{
    AiConnectionConfig, AiPersonaTone, AiProviderKind, AppLanguage, AppSettings, SecretStore,
    SettingsRepository, ThemeMode, DEFAULT_ACCENT_HEX, DEFAULT_DAILY_TOKEN_LIMIT,
};

const SETTINGS_KEY: &str = "core_preferences";
const AI_CONFIG_KEY: &str = "ai_connection_config";
const KEYRING_SERVICE: &str = "com.tnyn23.planflow";

fn default_accent() -> String {
    DEFAULT_ACCENT_HEX.to_string()
}

const fn default_true() -> bool {
    true
}

const fn default_token_limit() -> i64 {
    DEFAULT_DAILY_TOKEN_LIMIT
}

fn default_tone() -> String {
    AiPersonaTone::CompanionMentor.as_str().to_string()
}

#[derive(Debug, Deserialize, Serialize)]
struct StoredSettings {
    theme_mode: String,
    language: String,
    daily_capacity_minutes: i32,
    #[serde(default = "default_accent")]
    accent_hex: String,
    #[serde(default = "default_true")]
    auto_classify_on_add: bool,
    #[serde(default = "default_true")]
    sound_enabled: bool,
}

#[derive(Debug, Deserialize, Serialize)]
struct StoredAiConfig {
    provider: String,
    model: String,
    #[serde(default)]
    base_url: String,
    #[serde(default = "default_token_limit")]
    daily_token_limit: i64,
    #[serde(default = "default_tone")]
    persona_tone: String,
    #[serde(default)]
    persona_v2_migrated: bool,
    #[serde(default)]
    user_profile_md: String,
    #[serde(default)]
    custom_rules: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct SqliteSettingsRepository {
    db: SharedSqliteDb,
}

impl SqliteSettingsRepository {
    pub fn new(db: SharedSqliteDb) -> Self {
        Self { db }
    }
}

impl SettingsRepository for SqliteSettingsRepository {
    fn load(&self) -> DomainResult<AppSettings> {
        let conn = self.db.lock()?;
        let raw = conn
            .query_row(
                "SELECT value_json FROM app_settings WHERE key = ?1",
                [SETTINGS_KEY],
                |r| r.get::<_, String>(0),
            )
            .optional()
            .map_err(|err| {
                DomainError::unexpected("DB_LOAD_SETTINGS", format!("Load settings: {err}"))
            })?;

        match raw {
            Some(json) => {
                let stored: StoredSettings = serde_json::from_str(&json).map_err(|err| {
                    DomainError::unexpected("DB_PARSE_SETTINGS", format!("Parse settings: {err}"))
                })?;
                Ok(AppSettings {
                    theme_mode: ThemeMode::parse(&stored.theme_mode)?,
                    language: AppLanguage::parse(&stored.language)?,
                    daily_capacity_minutes: stored.daily_capacity_minutes,
                    accent_hex: stored.accent_hex,
                    auto_classify_on_add: stored.auto_classify_on_add,
                    sound_enabled: stored.sound_enabled,
                })
            }
            None => Ok(AppSettings::default()),
        }
    }

    fn save(&self, settings: &AppSettings, updated_at_utc: i64) -> DomainResult<()> {
        let conn = self.db.lock()?;
        let payload = StoredSettings {
            theme_mode: settings.theme_mode.as_str().to_string(),
            language: settings.language.as_str().to_string(),
            daily_capacity_minutes: settings.daily_capacity_minutes,
            accent_hex: settings.accent_hex.clone(),
            auto_classify_on_add: settings.auto_classify_on_add,
            sound_enabled: settings.sound_enabled,
        };
        let json = serde_json::to_string(&payload).map_err(|err| {
            DomainError::unexpected(
                "DB_SERIALIZE_SETTINGS",
                format!("Serialize settings: {err}"),
            )
        })?;
        conn.execute(
            "INSERT INTO app_settings (key, value_json, updated_at_utc)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET
                value_json = excluded.value_json,
                updated_at_utc = excluded.updated_at_utc",
            params![SETTINGS_KEY, json, updated_at_utc],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_SAVE_SETTINGS", format!("Save settings: {err}"))
        })?;
        Ok(())
    }

    fn load_ai_config(&self) -> DomainResult<AiConnectionConfig> {
        let conn = self.db.lock()?;
        let raw = conn
            .query_row(
                "SELECT value_json FROM app_settings WHERE key = ?1",
                [AI_CONFIG_KEY],
                |r| r.get::<_, String>(0),
            )
            .optional()
            .map_err(|err| {
                DomainError::unexpected("DB_LOAD_AI_CONFIG", format!("Load AI config: {err}"))
            })?;

        match raw {
            Some(json) => {
                let mut stored: StoredAiConfig = serde_json::from_str(&json).map_err(|err| {
                    DomainError::unexpected("DB_PARSE_AI_CONFIG", format!("Parse AI config: {err}"))
                })?;
                let mut tone = AiPersonaTone::parse(&stored.persona_tone)?;
                // Tu dong chuyen 1 lan tu giong strict_mentor cu sang companion_mentor moi
                if !stored.persona_v2_migrated {
                    if tone == AiPersonaTone::StrictMentor {
                        tone = AiPersonaTone::CompanionMentor;
                    }
                    stored.persona_tone = tone.as_str().to_string();
                    stored.persona_v2_migrated = true;
                    if let Ok(migrated_json) = serde_json::to_string(&stored) {
                        let _ = conn.execute(
                            "UPDATE app_settings SET value_json = ?1 WHERE key = ?2",
                            params![migrated_json, AI_CONFIG_KEY],
                        );
                    }
                }
                Ok(AiConnectionConfig {
                    provider: AiProviderKind::parse(&stored.provider)?,
                    model: stored.model,
                    base_url: stored.base_url,
                    daily_token_limit: stored.daily_token_limit,
                    persona_tone: tone,
                    user_profile_md: stored.user_profile_md,
                    custom_rules: stored.custom_rules,
                })
            }
            None => Ok(AiConnectionConfig::default()),
        }
    }

    fn save_ai_config(&self, config: &AiConnectionConfig, updated_at_utc: i64) -> DomainResult<()> {
        let conn = self.db.lock()?;
        let payload = StoredAiConfig {
            provider: config.provider.as_str().to_string(),
            model: config.model.clone(),
            base_url: config.base_url.clone(),
            daily_token_limit: config.daily_token_limit,
            persona_tone: config.persona_tone.as_str().to_string(),
            persona_v2_migrated: true,
            user_profile_md: config.user_profile_md.clone(),
            custom_rules: config.custom_rules.clone(),
        };
        let json = serde_json::to_string(&payload).map_err(|err| {
            DomainError::unexpected(
                "DB_SERIALIZE_AI_CONFIG",
                format!("Serialize AI config: {err}"),
            )
        })?;
        conn.execute(
            "INSERT INTO app_settings (key, value_json, updated_at_utc)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET
                value_json = excluded.value_json,
                updated_at_utc = excluded.updated_at_utc",
            params![AI_CONFIG_KEY, json, updated_at_utc],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_SAVE_AI_CONFIG", format!("Save AI config: {err}"))
        })?;
        Ok(())
    }

    fn get_blob(&self, key: &str) -> DomainResult<Option<String>> {
        let conn = self.db.lock()?;
        conn.query_row(
            "SELECT value_json FROM workspace_blobs WHERE key = ?1",
            [key],
            |r| r.get::<_, String>(0),
        )
        .optional()
        .map_err(|err| {
            DomainError::unexpected("DB_GET_BLOB_FAILED", format!("Load blob '{key}': {err}"))
        })
    }

    fn set_blob(&self, key: &str, value_json: &str, updated_at_utc: i64) -> DomainResult<()> {
        let conn = self.db.lock()?;
        conn.execute(
            "INSERT INTO workspace_blobs (key, value_json, updated_at_utc)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET
                value_json = excluded.value_json,
                updated_at_utc = excluded.updated_at_utc",
            params![key, value_json, updated_at_utc],
        )
        .map_err(|err| {
            DomainError::unexpected("DB_SET_BLOB_FAILED", format!("Save blob '{key}': {err}"))
        })?;
        Ok(())
    }
}

// Kho luu API Key an toan tren Windows Credential Manager (CurrentUser, 0 dong unsafe)
#[derive(Debug, Default, Clone, Copy)]
pub struct WindowsKeyringSecretStore;

impl SecretStore for WindowsKeyringSecretStore {
    fn set_secret(&self, account: &str, secret: &str) -> DomainResult<()> {
        let entry = Entry::new(KEYRING_SERVICE, account).map_err(|err| {
            DomainError::unexpected("SECRET_ENTRY_FAILED", format!("Keyring entry error: {err}"))
        })?;
        entry.set_password(secret).map_err(|err| {
            DomainError::unexpected(
                "SECRET_SAVE_FAILED",
                format!("Failed to save API key to Windows Credential Manager: {err}"),
            )
        })
    }

    fn get_secret(&self, account: &str) -> DomainResult<Option<String>> {
        let entry = Entry::new(KEYRING_SERVICE, account).map_err(|err| {
            DomainError::unexpected("SECRET_ENTRY_FAILED", format!("Keyring entry error: {err}"))
        })?;
        match entry.get_password() {
            Ok(val) if !val.trim().is_empty() => Ok(Some(val)),
            Ok(_) | Err(keyring::Error::NoEntry) => Ok(None),
            Err(err) => Err(DomainError::unexpected(
                "SECRET_READ_FAILED",
                format!("Failed to read API key from Windows Credential Manager: {err}"),
            )),
        }
    }

    fn delete_secret(&self, account: &str) -> DomainResult<()> {
        let entry = Entry::new(KEYRING_SERVICE, account).map_err(|err| {
            DomainError::unexpected("SECRET_ENTRY_FAILED", format!("Keyring entry error: {err}"))
        })?;
        match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(err) => Err(DomainError::unexpected(
                "SECRET_DELETE_FAILED",
                format!("Failed to delete API key from Windows Credential Manager: {err}"),
            )),
        }
    }
}

// Kho bi mat trong RAM phuc vu unit test doc lap voi OS
#[derive(Debug, Default)]
pub struct InMemorySecretStore {
    data: Mutex<HashMap<String, String>>,
}

impl SecretStore for InMemorySecretStore {
    fn set_secret(&self, account: &str, secret: &str) -> DomainResult<()> {
        let mut guard = self.data.lock().map_err(|_| {
            DomainError::unexpected("SECRET_LOCK_POISONED", "InMemorySecretStore lock poisoned.")
        })?;
        guard.insert(account.to_string(), secret.to_string());
        Ok(())
    }

    fn get_secret(&self, account: &str) -> DomainResult<Option<String>> {
        let guard = self.data.lock().map_err(|_| {
            DomainError::unexpected("SECRET_LOCK_POISONED", "InMemorySecretStore lock poisoned.")
        })?;
        Ok(guard.get(account).cloned())
    }

    fn delete_secret(&self, account: &str) -> DomainResult<()> {
        let mut guard = self.data.lock().map_err(|_| {
            DomainError::unexpected("SECRET_LOCK_POISONED", "InMemorySecretStore lock poisoned.")
        })?;
        guard.remove(account);
        Ok(())
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn sqlite_persists_extended_settings_ai_config_and_workspace_blobs() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let repo = SqliteSettingsRepository::new(db);

        let s = AppSettings {
            accent_hex: "#3f8f5f".to_string(),
            auto_classify_on_add: false,
            ..AppSettings::default()
        };
        repo.save(&s, 1_000).unwrap();

        let loaded = repo.load().unwrap();
        assert_eq!(loaded.accent_hex, "#3f8f5f");
        assert!(!loaded.auto_classify_on_add);

        let ai_cfg = AiConnectionConfig {
            provider: AiProviderKind::Gemini,
            model: "gemini-2.5-flash".to_string(),
            base_url: "https://generativelanguage.googleapis.com/v1beta".to_string(),
            daily_token_limit: 40_000,
            persona_tone: AiPersonaTone::CompanionMentor,
            user_profile_md: "Quản lý vận hành, giờ vàng 08:30-11:30".to_string(),
            custom_rules: vec!["Việc của anh Minh luôn P1".to_string()],
        };
        repo.save_ai_config(&ai_cfg, 1_500).unwrap();
        let loaded_ai = repo.load_ai_config().unwrap();
        assert_eq!(loaded_ai.provider, AiProviderKind::Gemini);
        assert_eq!(loaded_ai.daily_token_limit, 40_000);
        assert_eq!(loaded_ai.custom_rules.len(), 1);

        repo.set_blob("notes", r#"[{"id":"n-1"}]"#, 2_000).unwrap();
        assert_eq!(
            repo.get_blob("notes").unwrap().as_deref(),
            Some(r#"[{"id":"n-1"}]"#)
        );
    }

    #[test]
    fn in_memory_secret_store_roundtrip_and_delete() {
        let store = InMemorySecretStore::default();
        assert_eq!(store.get_secret("ai_key_gemini").unwrap(), None);
        store
            .set_secret("ai_key_gemini", "AIza-test-secret")
            .unwrap();
        assert_eq!(
            store.get_secret("ai_key_gemini").unwrap().as_deref(),
            Some("AIza-test-secret")
        );
        store.delete_secret("ai_key_gemini").unwrap();
        assert_eq!(store.get_secret("ai_key_gemini").unwrap(), None);
    }

    #[test]
    fn sqlite_migrates_legacy_strict_mentor_once_and_respects_manual_choice() {
        let db = SharedSqliteDb::open_in_memory().unwrap();
        let legacy_json = r#"{"provider":"gemini","model":"gemini-3.5-flash-lite","base_url":"https://generativelanguage.googleapis.com/v1beta","daily_token_limit":71000,"persona_tone":"strict_mentor","user_profile_md":"","custom_rules":[]}"#;
        {
            let conn = db.lock().unwrap();
            conn.execute(
                "INSERT INTO app_settings (key, value_json, updated_at_utc) VALUES (?1, ?2, ?3)",
                params![AI_CONFIG_KEY, legacy_json, 1_000_i64],
            )
            .unwrap();
        }

        let repo = SqliteSettingsRepository::new(db);
        let migrated = repo.load_ai_config().unwrap();
        assert_eq!(migrated.persona_tone, AiPersonaTone::CompanionMentor);

        // Neu nguoi dung chu dong doi lai StrictMentor thi lan doc sau phai giu nguyen
        let mut manual = migrated;
        manual.persona_tone = AiPersonaTone::StrictMentor;
        repo.save_ai_config(&manual, 2_000).unwrap();
        let reloaded = repo.load_ai_config().unwrap();
        assert_eq!(reloaded.persona_tone, AiPersonaTone::StrictMentor);
    }
}
