use planflow_building_blocks_domain::{DomainError, DomainResult};

pub const MAX_TITLE_LENGTH: usize = 200;
pub const MIN_ESTIMATE_MINUTES: i32 = 1;
pub const MAX_ESTIMATE_MINUTES: i32 = 1440;
pub const MAX_MIT_PER_DAY: usize = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Priority {
    P1,
    P2,
    P3,
    P4,
}

impl Priority {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::P1 => "P1",
            Self::P2 => "P2",
            Self::P3 => "P3",
            Self::P4 => "P4",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_uppercase().as_str() {
            "P1" => Ok(Self::P1),
            "P2" => Ok(Self::P2),
            "P3" => Ok(Self::P3),
            "P4" => Ok(Self::P4),
            _ => Err(DomainError::validation(
                "TASKS_INVALID_PRIORITY",
                format!("Unsupported priority '{raw}'."),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Quadrant {
    DoNow,
    Schedule,
    Delegate,
    Eliminate,
    Someday,
    Inbox,
}

impl Quadrant {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::DoNow => "do_now",
            Self::Schedule => "schedule",
            Self::Delegate => "delegate",
            Self::Eliminate => "eliminate",
            Self::Someday => "someday",
            Self::Inbox => "inbox",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "do_now" => Ok(Self::DoNow),
            "schedule" => Ok(Self::Schedule),
            "delegate" => Ok(Self::Delegate),
            "eliminate" => Ok(Self::Eliminate),
            "someday" => Ok(Self::Someday),
            "inbox" => Ok(Self::Inbox),
            _ => Err(DomainError::validation(
                "TASKS_INVALID_QUADRANT",
                format!("Unsupported quadrant '{raw}'."),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WorkStatus {
    Todo,
    InProgress,
    Done,
    Archived,
}

impl WorkStatus {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Todo => "todo",
            Self::InProgress => "in_progress",
            Self::Done => "done",
            Self::Archived => "archived",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "todo" => Ok(Self::Todo),
            "in_progress" => Ok(Self::InProgress),
            "done" => Ok(Self::Done),
            "archived" => Ok(Self::Archived),
            _ => Err(DomainError::validation(
                "TASKS_INVALID_STATUS",
                format!("Unsupported task status '{raw}'."),
            )),
        }
    }
}

// Nhom cong viec hang ngay (5 nhom cot loi)
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskCategory {
    Work,
    Finance,
    Health,
    Family,
    Personal,
}

impl TaskCategory {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Work => "work",
            Self::Finance => "finance",
            Self::Health => "health",
            Self::Family => "family",
            Self::Personal => "personal",
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "work" => Ok(Self::Work),
            "finance" => Ok(Self::Finance),
            "health" => Ok(Self::Health),
            "family" => Ok(Self::Family),
            "personal" => Ok(Self::Personal),
            _ => Err(DomainError::validation(
                "TASKS_INVALID_CATEGORY",
                format!("Unsupported task category '{raw}'."),
            )),
        }
    }
}

// Truong co the khoa sua tay theo BR-002 (bitmask 6 bit)
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LockableField {
    Priority,
    Quadrant,
    Estimate,
    Schedule,
    Status,
    Category,
}

impl LockableField {
    pub const fn bit(self) -> u32 {
        match self {
            Self::Priority => 1 << 0,
            Self::Quadrant => 1 << 1,
            Self::Estimate => 1 << 2,
            Self::Schedule => 1 << 3,
            Self::Status => 1 << 4,
            Self::Category => 1 << 5,
        }
    }

    pub fn parse(raw: &str) -> DomainResult<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "priority" => Ok(Self::Priority),
            "quadrant" => Ok(Self::Quadrant),
            "estimate" | "estimate_minutes" => Ok(Self::Estimate),
            "schedule" | "planned_date" => Ok(Self::Schedule),
            "status" => Ok(Self::Status),
            "category" => Ok(Self::Category),
            _ => Err(DomainError::validation(
                "TASKS_INVALID_LOCK_FIELD",
                format!("Unsupported lock field '{raw}'."),
            )),
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ManualOverrideMask(u32);

impl ManualOverrideMask {
    pub const fn from_bits(bits: u32) -> Self {
        Self(bits)
    }

    pub const fn bits(self) -> u32 {
        self.0
    }

    pub const fn is_locked(self, field: LockableField) -> bool {
        (self.0 & field.bit()) != 0
    }

    pub fn lock(&mut self, field: LockableField) {
        self.0 |= field.bit();
    }

    pub fn unlock(&mut self, field: LockableField) {
        self.0 &= !field.bit();
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorkItemSnapshot {
    pub id: String,
    pub milestone_id: Option<String>,
    pub title: String,
    pub description_md: String,
    pub status: WorkStatus,
    pub category: TaskCategory,
    pub classified_by: String,
    pub priority: Priority,
    pub quadrant: Quadrant,
    pub is_mit: bool,
    pub estimate_minutes: Option<i32>,
    pub planned_date: Option<String>,
    pub timebox_start_min: Option<i32>,
    pub waiting_for_person: Option<String>,
    pub waiting_since_utc: Option<i64>,
    pub tags: Vec<String>,
    pub manual_override_mask: ManualOverrideMask,
    pub created_at_utc: i64,
    pub updated_at_utc: i64,
    pub deleted_at_utc: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorkItem {
    id: String,
    milestone_id: Option<String>,
    title: String,
    description_md: String,
    status: WorkStatus,
    category: TaskCategory,
    classified_by: String,
    priority: Priority,
    quadrant: Quadrant,
    is_mit: bool,
    estimate_minutes: Option<i32>,
    planned_date: Option<String>,
    timebox_start_min: Option<i32>,
    waiting_for_person: Option<String>,
    waiting_since_utc: Option<i64>,
    tags: Vec<String>,
    manual_override_mask: ManualOverrideMask,
    created_at_utc: i64,
    updated_at_utc: i64,
    deleted_at_utc: Option<i64>,
}

fn validate_title(raw: &str) -> DomainResult<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(DomainError::validation(
            "TASKS_EMPTY_TITLE",
            "Task title cannot be empty.",
        ));
    }
    if trimmed.chars().count() > MAX_TITLE_LENGTH {
        return Err(DomainError::validation(
            "TASKS_TITLE_TOO_LONG",
            format!("Task title cannot exceed {MAX_TITLE_LENGTH} characters."),
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_estimate(minutes: Option<i32>) -> DomainResult<Option<i32>> {
    if let Some(m) = minutes {
        if !(MIN_ESTIMATE_MINUTES..=MAX_ESTIMATE_MINUTES).contains(&m) {
            return Err(DomainError::validation(
                "TASKS_INVALID_ESTIMATE",
                format!(
                    "Estimate minutes must be between {MIN_ESTIMATE_MINUTES} and {MAX_ESTIMATE_MINUTES}."
                ),
            ));
        }
    }
    Ok(minutes)
}

impl WorkItem {
    #[allow(clippy::too_many_arguments)]
    pub fn create(
        id: impl Into<String>,
        raw_title: &str,
        priority: Priority,
        quadrant: Quadrant,
        estimate_minutes: Option<i32>,
        planned_date: Option<String>,
        milestone_id: Option<String>,
        tags: Vec<String>,
        now_utc_ms: i64,
    ) -> DomainResult<Self> {
        let id = id.into();
        if id.trim().is_empty() {
            return Err(DomainError::validation(
                "TASKS_EMPTY_ID",
                "Task ID cannot be empty.",
            ));
        }
        let title = validate_title(raw_title)?;
        let estimate_minutes = validate_estimate(estimate_minutes)?;

        Ok(Self {
            id,
            milestone_id,
            title,
            description_md: String::new(),
            status: WorkStatus::Todo,
            category: TaskCategory::Work,
            classified_by: "ai".to_string(),
            priority,
            quadrant,
            is_mit: false,
            estimate_minutes,
            planned_date,
            timebox_start_min: None,
            waiting_for_person: None,
            waiting_since_utc: None,
            tags,
            manual_override_mask: ManualOverrideMask::default(),
            created_at_utc: now_utc_ms,
            updated_at_utc: now_utc_ms,
            deleted_at_utc: None,
        })
    }

    pub fn rehydrate(snapshot: WorkItemSnapshot) -> Self {
        Self {
            id: snapshot.id,
            milestone_id: snapshot.milestone_id,
            title: snapshot.title,
            description_md: snapshot.description_md,
            status: snapshot.status,
            category: snapshot.category,
            classified_by: snapshot.classified_by,
            priority: snapshot.priority,
            quadrant: snapshot.quadrant,
            is_mit: snapshot.is_mit,
            estimate_minutes: snapshot.estimate_minutes,
            planned_date: snapshot.planned_date,
            timebox_start_min: snapshot.timebox_start_min,
            waiting_for_person: snapshot.waiting_for_person,
            waiting_since_utc: snapshot.waiting_since_utc,
            tags: snapshot.tags,
            manual_override_mask: snapshot.manual_override_mask,
            created_at_utc: snapshot.created_at_utc,
            updated_at_utc: snapshot.updated_at_utc,
            deleted_at_utc: snapshot.deleted_at_utc,
        }
    }

    // Sua tay truc tiep: tu dong bat bit khoa BR-002 cho dung truong vua thay doi
    pub fn set_title(&mut self, raw_title: &str, now_utc_ms: i64) -> DomainResult<()> {
        self.title = validate_title(raw_title)?;
        self.updated_at_utc = now_utc_ms;
        Ok(())
    }

    pub fn set_description_md(&mut self, description: String, now_utc_ms: i64) {
        self.description_md = description;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn manual_set_priority(&mut self, priority: Priority, now_utc_ms: i64) {
        self.priority = priority;
        self.manual_override_mask.lock(LockableField::Priority);
        self.updated_at_utc = now_utc_ms;
    }

    pub fn manual_set_quadrant(&mut self, quadrant: Quadrant, now_utc_ms: i64) {
        self.quadrant = quadrant;
        self.manual_override_mask.lock(LockableField::Quadrant);
        self.updated_at_utc = now_utc_ms;
    }

    pub fn manual_set_estimate(
        &mut self,
        estimate_minutes: Option<i32>,
        now_utc_ms: i64,
    ) -> DomainResult<()> {
        self.estimate_minutes = validate_estimate(estimate_minutes)?;
        self.manual_override_mask.lock(LockableField::Estimate);
        self.updated_at_utc = now_utc_ms;
        Ok(())
    }

    pub fn manual_set_schedule(&mut self, planned_date: Option<String>, now_utc_ms: i64) {
        self.planned_date = planned_date;
        self.manual_override_mask.lock(LockableField::Schedule);
        self.updated_at_utc = now_utc_ms;
    }

    pub fn manual_set_status(&mut self, status: WorkStatus, now_utc_ms: i64) {
        self.status = status;
        self.manual_override_mask.lock(LockableField::Status);
        self.updated_at_utc = now_utc_ms;
    }

    pub fn manual_set_category(&mut self, category: TaskCategory, now_utc_ms: i64) {
        self.category = category;
        self.manual_override_mask.lock(LockableField::Category);
        self.updated_at_utc = now_utc_ms;
    }

    pub fn set_initial_classification(
        &mut self,
        category: TaskCategory,
        classified_by: impl Into<String>,
        waiting_for: Option<String>,
        now_utc_ms: i64,
    ) {
        self.category = category;
        self.classified_by = classified_by.into();
        if let Some(person) = waiting_for {
            self.set_waiting_for(Some(person), now_utc_ms);
        }
    }

    pub fn set_timebox_start_min(&mut self, start_min: Option<i32>, now_utc_ms: i64) {
        self.timebox_start_min = start_min;
        self.updated_at_utc = now_utc_ms;
    }

    // AI phan loai lai cac truong chua khoa (ton trong 100% BR-002 ManualOverrideMask)
    pub fn reclassify_unlocked(
        &mut self,
        category: TaskCategory,
        priority: Priority,
        quadrant: Quadrant,
        estimate_minutes: i32,
        now_utc_ms: i64,
    ) -> Vec<&'static str> {
        let mut changed = Vec::new();
        if !self.manual_override_mask.is_locked(LockableField::Category) {
            self.category = category;
            changed.push("category");
        }
        if !self.manual_override_mask.is_locked(LockableField::Priority) {
            self.priority = priority;
            changed.push("priority");
        }
        if !self.manual_override_mask.is_locked(LockableField::Quadrant) {
            self.quadrant = quadrant;
            changed.push("quadrant");
        }
        if !self.manual_override_mask.is_locked(LockableField::Estimate) {
            self.estimate_minutes = Some(estimate_minutes);
            changed.push("estimate_minutes");
        }
        self.classified_by = "ai".to_string();
        self.updated_at_utc = now_utc_ms;
        changed
    }

    pub fn restore_from_trash(&mut self, now_utc_ms: i64) {
        self.deleted_at_utc = None;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn set_is_mit(&mut self, is_mit: bool, now_utc_ms: i64) {
        self.is_mit = is_mit;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn set_milestone_id(&mut self, milestone_id: Option<String>, now_utc_ms: i64) {
        self.milestone_id = milestone_id;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn set_waiting_for(&mut self, person: Option<String>, now_utc_ms: i64) {
        let cleaned = person
            .map(|p| p.trim().trim_start_matches('@').to_string())
            .filter(|p| !p.is_empty());
        match cleaned {
            Some(name) => {
                if self.waiting_for_person.as_deref() != Some(name.as_str()) {
                    self.waiting_since_utc = Some(now_utc_ms);
                }
                self.waiting_for_person = Some(name);
            }
            None => {
                self.waiting_for_person = None;
                self.waiting_since_utc = None;
            }
        }
        self.updated_at_utc = now_utc_ms;
    }

    pub fn set_tags(&mut self, tags: Vec<String>, now_utc_ms: i64) {
        self.tags = tags;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn unlock_field(&mut self, field: LockableField, now_utc_ms: i64) {
        self.manual_override_mask.unlock(field);
        self.updated_at_utc = now_utc_ms;
    }

    // Luat BR-002: AI khong duoc phep tu ghi de truong dang khoa sua tay
    pub fn ai_auto_set_priority(
        &mut self,
        priority: Priority,
        now_utc_ms: i64,
    ) -> DomainResult<()> {
        if self.manual_override_mask.is_locked(LockableField::Priority) {
            return Err(DomainError::conflict(
                "TASKS_MANUAL_LOCK_ACTIVE",
                "Priority is locked by manual override (BR-002).",
            ));
        }
        self.priority = priority;
        self.updated_at_utc = now_utc_ms;
        Ok(())
    }

    pub fn ai_auto_set_quadrant(
        &mut self,
        quadrant: Quadrant,
        now_utc_ms: i64,
    ) -> DomainResult<()> {
        if self.manual_override_mask.is_locked(LockableField::Quadrant) {
            return Err(DomainError::conflict(
                "TASKS_MANUAL_LOCK_ACTIVE",
                "Quadrant is locked by manual override (BR-002).",
            ));
        }
        self.quadrant = quadrant;
        self.updated_at_utc = now_utc_ms;
        Ok(())
    }

    // Ap dung de xuat AI sau khi nguoi dung chu dong bam "Ap dung 1-click" (TC-005)
    pub fn apply_confirmed_priority(&mut self, priority: Priority, now_utc_ms: i64) {
        self.priority = priority;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn apply_confirmed_quadrant(&mut self, quadrant: Quadrant, now_utc_ms: i64) {
        self.quadrant = quadrant;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn apply_confirmed_planned_date(&mut self, planned_date: Option<String>, now_utc_ms: i64) {
        self.planned_date = planned_date;
        self.updated_at_utc = now_utc_ms;
    }

    pub fn rollover_to_date(&mut self, new_date: String, now_utc_ms: i64) {
        self.planned_date = Some(new_date);
        // Xoa khung gio cu de tranh trung lich khi doi sang ngay khac
        self.timebox_start_min = None;
        self.updated_at_utc = now_utc_ms;
    }

    // Xoa mem theo BR-004 (giu 30 ngay trong Thung rac)
    pub fn soft_delete(&mut self, now_utc_ms: i64) {
        self.deleted_at_utc = Some(now_utc_ms);
        self.updated_at_utc = now_utc_ms;
    }

    pub fn id(&self) -> &str {
        &self.id
    }

    pub fn milestone_id(&self) -> Option<&str> {
        self.milestone_id.as_deref()
    }

    pub fn title(&self) -> &str {
        &self.title
    }

    pub fn description_md(&self) -> &str {
        &self.description_md
    }

    pub fn status(&self) -> WorkStatus {
        self.status
    }

    pub fn category(&self) -> TaskCategory {
        self.category
    }

    pub fn classified_by(&self) -> &str {
        &self.classified_by
    }

    pub fn priority(&self) -> Priority {
        self.priority
    }

    pub fn quadrant(&self) -> Quadrant {
        self.quadrant
    }

    pub fn is_mit(&self) -> bool {
        self.is_mit
    }

    pub fn estimate_minutes(&self) -> Option<i32> {
        self.estimate_minutes
    }

    pub fn planned_date(&self) -> Option<&str> {
        self.planned_date.as_deref()
    }

    pub fn timebox_start_min(&self) -> Option<i32> {
        self.timebox_start_min
    }

    pub fn waiting_for_person(&self) -> Option<&str> {
        self.waiting_for_person.as_deref()
    }

    pub fn waiting_since_utc(&self) -> Option<i64> {
        self.waiting_since_utc
    }

    pub fn tags(&self) -> &[String] {
        &self.tags
    }

    pub fn manual_override_mask(&self) -> ManualOverrideMask {
        self.manual_override_mask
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

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;
    use planflow_building_blocks_domain::ErrorKind;

    // Traceability: FR-001, BR-001, TC-002
    #[test]
    fn create_rejects_empty_title_and_out_of_range_estimate() {
        let err_empty = WorkItem::create(
            "w-1",
            "   ",
            Priority::P2,
            Quadrant::DoNow,
            Some(30),
            None,
            None,
            vec![],
            1_000,
        )
        .unwrap_err();
        assert_eq!(err_empty.kind(), ErrorKind::Validation);
        assert_eq!(err_empty.code(), "TASKS_EMPTY_TITLE");

        let err_zero = WorkItem::create(
            "w-2",
            "Valid title",
            Priority::P2,
            Quadrant::DoNow,
            Some(0),
            None,
            None,
            vec![],
            1_000,
        )
        .unwrap_err();
        assert_eq!(err_zero.kind(), ErrorKind::Validation);
        assert_eq!(err_zero.code(), "TASKS_INVALID_ESTIMATE");

        let err_large = WorkItem::create(
            "w-3",
            "Valid title",
            Priority::P2,
            Quadrant::DoNow,
            Some(2000),
            None,
            None,
            vec![],
            1_000,
        )
        .unwrap_err();
        assert_eq!(err_large.kind(), ErrorKind::Validation);
        assert_eq!(err_large.code(), "TASKS_INVALID_ESTIMATE");
    }

    // Traceability: BR-002, UC-002, TC-004
    #[test]
    fn manual_override_locks_priority_and_blocks_ai_auto_overwrite() {
        let mut item = WorkItem::create(
            "w-1",
            "Design SQLite ERD",
            Priority::P2,
            Quadrant::DoNow,
            Some(60),
            Some("2026-12-30".to_string()),
            None,
            vec![],
            1_000,
        )
        .unwrap();

        item.manual_set_priority(Priority::P1, 2_000);
        assert!(item
            .manual_override_mask()
            .is_locked(LockableField::Priority));
        assert!(!item
            .manual_override_mask()
            .is_locked(LockableField::Quadrant));

        let err = item.ai_auto_set_priority(Priority::P3, 3_000).unwrap_err();
        assert_eq!(err.kind(), ErrorKind::Conflict);
        assert_eq!(err.code(), "TASKS_MANUAL_LOCK_ACTIVE");
        assert_eq!(item.priority(), Priority::P1);
    }

    // Traceability: BR-002, UC-003, TC-005
    #[test]
    fn confirmed_one_click_ai_suggestion_updates_even_if_locked() {
        let mut item = WorkItem::create(
            "w-1",
            "Clean backlog",
            Priority::P1,
            Quadrant::DoNow,
            Some(30),
            Some("2026-12-30".to_string()),
            None,
            vec![],
            1_000,
        )
        .unwrap();
        item.manual_set_priority(Priority::P1, 2_000);

        item.apply_confirmed_priority(Priority::P2, 3_000);
        assert_eq!(item.priority(), Priority::P2);
    }
}
