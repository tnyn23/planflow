// Lop Domain module SettingsBackup: cau hinh theme M1/NG1, ngon ngu VI/EN, dung luong ngay va cau hinh ket noi AI
use planflow_building_blocks_domain::{DomainError, DomainResult};

pub const DEFAULT_DAILY_CAPACITY_MINUTES: i32 = 480;
pub const DEFAULT_ACCENT_HEX: &str = "#c96442";
pub const DEFAULT_DAILY_TOKEN_LIMIT: i64 = 50_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ThemeMode {
    Auto,
    Light,
    Dark,
}

impl ThemeMode {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Light => "light",
            Self::Dark => "dark",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "auto" => Ok(Self::Auto),
            "light" => Ok(Self::Light),
            "dark" => Ok(Self::Dark),
            _ => Err(DomainError::validation(
                "SETTINGS_INVALID_THEME",
                format!("Unsupported theme mode '{raw}'."),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AppLanguage {
    Vi,
    En,
}

impl AppLanguage {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Vi => "vi",
            Self::En => "en",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "vi" => Ok(Self::Vi),
            "en" => Ok(Self::En),
            _ => Err(DomainError::validation(
                "SETTINGS_INVALID_LANGUAGE",
                format!("Unsupported language '{raw}'."),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiProviderKind {
    Offline,
    Gemini,
    OpenAiCompatible,
    Ollama,
}

impl AiProviderKind {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Offline => "offline",
            Self::Gemini => "gemini",
            Self::OpenAiCompatible => "openai_compatible",
            Self::Ollama => "ollama",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "offline" | "heuristic" => Ok(Self::Offline),
            "gemini" => Ok(Self::Gemini),
            "openai_compatible" | "openai" | "openrouter" => Ok(Self::OpenAiCompatible),
            "ollama" => Ok(Self::Ollama),
            _ => Err(DomainError::validation(
                "AI_INVALID_PROVIDER",
                format!("Unsupported AI provider '{raw}'."),
            )),
        }
    }

    pub const fn default_model(self) -> &'static str {
        match self {
            Self::Offline => "rust-heuristic",
            Self::Gemini => "gemini-3.5-flash-lite",
            Self::OpenAiCompatible => "gpt-4o-mini",
            Self::Ollama => "qwen2.5:7b",
        }
    }

    pub const fn default_base_url(self) -> &'static str {
        match self {
            Self::Offline => "",
            Self::Gemini => "https://generativelanguage.googleapis.com/v1beta",
            Self::OpenAiCompatible => "https://api.openai.com/v1",
            Self::Ollama => "http://127.0.0.1:11434",
        }
    }

    pub const fn requires_api_key(self) -> bool {
        matches!(self, Self::Gemini | Self::OpenAiCompatible)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiPersonaTone {
    CompanionMentor,
    StrictMentor,
    Gentle,
    Concise,
}

impl AiPersonaTone {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::CompanionMentor => "companion_mentor",
            Self::StrictMentor => "strict_mentor",
            Self::Gentle => "gentle",
            Self::Concise => "concise",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "companion_mentor" => Ok(Self::CompanionMentor),
            "strict_mentor" => Ok(Self::StrictMentor),
            "gentle" => Ok(Self::Gentle),
            "concise" => Ok(Self::Concise),
            _ => Err(DomainError::validation(
                "AI_INVALID_PERSONA_TONE",
                format!("Unsupported AI persona tone '{raw}'."),
            )),
        }
    }
}

// Cau hinh ket noi AI va ho so ca nhan hoa (KHONG bao gio chua API Key plaintext)
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AiConnectionConfig {
    pub provider: AiProviderKind,
    pub model: String,
    pub base_url: String,
    pub daily_token_limit: i64,
    pub persona_tone: AiPersonaTone,
    pub user_profile_md: String,
    pub custom_rules: Vec<String>,
}

impl Default for AiConnectionConfig {
    fn default() -> Self {
        Self {
            provider: AiProviderKind::Offline,
            model: AiProviderKind::Gemini.default_model().to_string(),
            base_url: AiProviderKind::Gemini.default_base_url().to_string(),
            daily_token_limit: DEFAULT_DAILY_TOKEN_LIMIT,
            persona_tone: AiPersonaTone::CompanionMentor,
            user_profile_md: String::new(),
            custom_rules: Vec::new(),
        }
    }
}

impl AiConnectionConfig {
    pub fn validate(&self) -> DomainResult<()> {
        if !(1_000..=5_000_000).contains(&self.daily_token_limit) {
            return Err(DomainError::validation(
                "AI_INVALID_TOKEN_LIMIT",
                "Daily token limit must be between 1,000 and 5,000,000.",
            ));
        }
        if self.model.trim().is_empty() && self.provider != AiProviderKind::Offline {
            return Err(DomainError::validation(
                "AI_EMPTY_MODEL",
                "Model name cannot be empty for an online or local AI provider.",
            ));
        }
        if !self.base_url.trim().is_empty()
            && !(self.base_url.starts_with("https://") || self.base_url.starts_with("http://"))
        {
            return Err(DomainError::validation(
                "AI_INVALID_BASE_URL",
                "Base URL must start with http:// or https://.",
            ));
        }
        if self.user_profile_md.chars().count() > 2_000 {
            return Err(DomainError::validation(
                "AI_PROFILE_TOO_LONG",
                "User profile description must be 2,000 characters or fewer.",
            ));
        }
        if self.custom_rules.len() > 30 {
            return Err(DomainError::validation(
                "AI_TOO_MANY_RULES",
                "Custom AI rules cannot exceed 30 items.",
            ));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppSettings {
    pub theme_mode: ThemeMode,
    pub language: AppLanguage,
    pub daily_capacity_minutes: i32,
    pub accent_hex: String,
    pub auto_classify_on_add: bool,
    pub sound_enabled: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme_mode: ThemeMode::Auto,
            language: AppLanguage::Vi,
            daily_capacity_minutes: DEFAULT_DAILY_CAPACITY_MINUTES,
            accent_hex: DEFAULT_ACCENT_HEX.to_string(),
            auto_classify_on_add: true,
            sound_enabled: true,
        }
    }
}

impl AppSettings {
    pub fn validate(&self) -> DomainResult<()> {
        if !(60..=1440).contains(&self.daily_capacity_minutes) {
            return Err(DomainError::validation(
                "SETTINGS_INVALID_CAPACITY",
                "Daily capacity minutes must be between 60 and 1440.",
            ));
        }
        let hex = self.accent_hex.trim();
        let valid_hex = hex.len() == 7
            && hex.starts_with('#')
            && hex[1..].chars().all(|c| c.is_ascii_hexdigit());
        if !valid_hex {
            return Err(DomainError::validation(
                "SETTINGS_INVALID_ACCENT",
                "Accent color must be a 6-digit hex color like #c96442.",
            ));
        }
        Ok(())
    }
}

pub trait SettingsRepository: Send + Sync {
    fn load(&self) -> DomainResult<AppSettings>;
    fn save(&self, settings: &AppSettings, updated_at_utc: i64) -> DomainResult<()>;
    fn load_ai_config(&self) -> DomainResult<AiConnectionConfig>;
    fn save_ai_config(&self, config: &AiConnectionConfig, updated_at_utc: i64) -> DomainResult<()>;
    fn get_blob(&self, key: &str) -> DomainResult<Option<String>>;
    fn set_blob(&self, key: &str, value_json: &str, updated_at_utc: i64) -> DomainResult<()>;
}

// Truu tuong hoa kho bi mat (Windows Credential Manager o infrastructure, InMemory cho test)
pub trait SecretStore: Send + Sync {
    fn set_secret(&self, account: &str, secret: &str) -> DomainResult<()>;
    fn get_secret(&self, account: &str) -> DomainResult<Option<String>>;
    fn delete_secret(&self, account: &str) -> DomainResult<()>;
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn persona_tone_defaults_to_companion_mentor_and_keeps_legacy_values() {
        assert_eq!(
            AiConnectionConfig::default().persona_tone,
            AiPersonaTone::CompanionMentor
        );
        assert_eq!(
            AiPersonaTone::parse("companion_mentor").unwrap(),
            AiPersonaTone::CompanionMentor
        );
        assert_eq!(
            AiPersonaTone::parse("strict_mentor").unwrap(),
            AiPersonaTone::StrictMentor
        );
        assert_eq!(
            AiPersonaTone::parse("gentle").unwrap(),
            AiPersonaTone::Gentle
        );
        assert_eq!(
            AiPersonaTone::parse("concise").unwrap(),
            AiPersonaTone::Concise
        );
        assert!(AiPersonaTone::parse("unknown_tone").is_err());
    }
}
