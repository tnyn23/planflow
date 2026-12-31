// Lop Domain module Milestones: 4 loai Moc quan trong + trang thai + port Repository
use planflow_building_blocks_domain::{DomainError, DomainResult};

pub const MAX_MILESTONE_TITLE_LEN: usize = 160;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MilestoneKind {
    Deadline,
    Annual,
    Okr,
    Learning,
}

impl MilestoneKind {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Deadline => "deadline",
            Self::Annual => "annual",
            Self::Okr => "okr",
            Self::Learning => "learning",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "deadline" => Ok(Self::Deadline),
            "annual" => Ok(Self::Annual),
            "okr" => Ok(Self::Okr),
            "learning" => Ok(Self::Learning),
            _ => Err(DomainError::validation(
                "MILESTONES_INVALID_KIND",
                format!("Unsupported milestone kind '{raw}'."),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MilestoneStatus {
    Planned,
    Active,
    AtRisk,
    Completed,
    Missed,
}

impl MilestoneStatus {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Planned => "planned",
            Self::Active => "active",
            Self::AtRisk => "at_risk",
            Self::Completed => "completed",
            Self::Missed => "missed",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "planned" => Ok(Self::Planned),
            "active" => Ok(Self::Active),
            "at_risk" => Ok(Self::AtRisk),
            "completed" => Ok(Self::Completed),
            "missed" => Ok(Self::Missed),
            _ => Err(DomainError::validation(
                "MILESTONES_INVALID_STATUS",
                format!("Unsupported milestone status '{raw}'."),
            )),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Milestone {
    id: String,
    title: String,
    kind: MilestoneKind,
    target_date: String,
    is_lunar: bool,
    color_hex: String,
    status: MilestoneStatus,
    created_at_utc: i64,
    updated_at_utc: i64,
    deleted_at_utc: Option<i64>,
}

fn validate_title(raw: &str) -> DomainResult<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(DomainError::validation(
            "MILESTONES_EMPTY_TITLE",
            "Milestone title cannot be empty.",
        ));
    }
    if trimmed.chars().count() > MAX_MILESTONE_TITLE_LEN {
        return Err(DomainError::validation(
            "MILESTONES_TITLE_TOO_LONG",
            format!("Milestone title cannot exceed {MAX_MILESTONE_TITLE_LEN} characters."),
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_iso_date(raw: &str) -> DomainResult<String> {
    let trimmed = raw.trim();
    let bytes = trimmed.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return Err(DomainError::validation(
            "MILESTONES_INVALID_DATE",
            "Target date must follow YYYY-MM-DD format.",
        ));
    }
    Ok(trimmed.to_string())
}

impl Milestone {
    pub fn create(
        id: impl Into<String>,
        raw_title: &str,
        kind: MilestoneKind,
        raw_target_date: &str,
        is_lunar: bool,
        color_hex: Option<String>,
        now_utc_ms: i64,
    ) -> DomainResult<Self> {
        let title = validate_title(raw_title)?;
        let target_date = validate_iso_date(raw_target_date)?;
        let color = color_hex
            .map(|c| c.trim().to_string())
            .filter(|c| c.starts_with('#') && c.len() == 7)
            .unwrap_or_else(|| "#c96442".to_string());

        Ok(Self {
            id: id.into(),
            title,
            kind,
            target_date,
            is_lunar,
            color_hex: color,
            status: MilestoneStatus::Active,
            created_at_utc: now_utc_ms,
            updated_at_utc: now_utc_ms,
            deleted_at_utc: None,
        })
    }

    #[allow(clippy::too_many_arguments)]
    pub fn rehydrate(
        id: String,
        title: String,
        kind: MilestoneKind,
        target_date: String,
        is_lunar: bool,
        color_hex: String,
        status: MilestoneStatus,
        created_at_utc: i64,
        updated_at_utc: i64,
        deleted_at_utc: Option<i64>,
    ) -> Self {
        Self {
            id,
            title,
            kind,
            target_date,
            is_lunar,
            color_hex,
            status,
            created_at_utc,
            updated_at_utc,
            deleted_at_utc,
        }
    }

    pub fn update(
        &mut self,
        title: Option<&str>,
        kind: Option<MilestoneKind>,
        target_date: Option<&str>,
        status: Option<MilestoneStatus>,
        color_hex: Option<String>,
        now_utc_ms: i64,
    ) -> DomainResult<()> {
        if let Some(t) = title {
            self.title = validate_title(t)?;
        }
        if let Some(k) = kind {
            self.kind = k;
        }
        if let Some(d) = target_date {
            self.target_date = validate_iso_date(d)?;
        }
        if let Some(s) = status {
            self.status = s;
        }
        if let Some(c) = color_hex {
            let trimmed = c.trim();
            if trimmed.starts_with('#') && trimmed.len() == 7 {
                self.color_hex = trimmed.to_string();
            }
        }
        self.updated_at_utc = now_utc_ms;
        Ok(())
    }

    pub fn soft_delete(&mut self, now_utc_ms: i64) {
        self.deleted_at_utc = Some(now_utc_ms);
        self.updated_at_utc = now_utc_ms;
    }

    pub fn restore(&mut self, now_utc_ms: i64) {
        self.deleted_at_utc = None;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn id(&self) -> &str {
        &self.id
    }

    pub fn title(&self) -> &str {
        &self.title
    }

    pub fn kind(&self) -> MilestoneKind {
        self.kind
    }

    pub fn target_date(&self) -> &str {
        &self.target_date
    }

    pub fn is_lunar(&self) -> bool {
        self.is_lunar
    }

    pub fn color_hex(&self) -> &str {
        &self.color_hex
    }

    pub fn status(&self) -> MilestoneStatus {
        self.status
    }

    pub fn created_at_utc(&self) -> i64 {
        self.created_at_utc
    }

    pub fn updated_at_utc(&self) -> i64 {
        self.updated_at_utc
    }

    pub fn deleted_at_utc(&self) -> Option<i64> {
        self.deleted_at_utc
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MilestoneWithStats {
    pub milestone: Milestone,
    pub total_tasks: usize,
    pub completed_tasks: usize,
}

pub trait MilestoneRepository: Send + Sync {
    fn save(&self, milestone: &Milestone) -> DomainResult<()>;
    fn find_by_id(&self, id: &str) -> DomainResult<Option<Milestone>>;
    fn find_by_id_including_deleted(&self, id: &str) -> DomainResult<Option<Milestone>>;
    fn list_active_with_stats(&self) -> DomainResult<Vec<MilestoneWithStats>>;
    fn list_deleted(&self) -> DomainResult<Vec<Milestone>>;
    fn purge_by_id(&self, id: &str) -> DomainResult<()>;
    fn purge_deleted_older_than(&self, cutoff_utc_ms: i64) -> DomainResult<usize>;
}
