use std::sync::Arc;

use planflow_building_blocks_domain::{Clock, DomainError, DomainResult};
use planflow_tasks_domain::{
    auto_classify_task, parse_quick_syntax, LockableField, Priority, Quadrant, TaskCategory,
    TaskRepository, WorkItem, WorkStatus, MAX_MIT_PER_DAY,
};

use crate::{
    AiClassificationUpdate, ConfirmedAiChange, ManualUpdateTaskRequest, QuickCaptureRequest,
    RolloverResultDto, TasksModuleApi, WorkItemDto,
};

pub trait IdGenerator: Send + Sync {
    fn next_id(&self) -> String;
}

pub struct TasksService {
    repository: Arc<dyn TaskRepository>,
    clock: Arc<dyn Clock>,
    id_generator: Arc<dyn IdGenerator>,
}

impl std::fmt::Debug for TasksService {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("TasksService").finish_non_exhaustive()
    }
}

impl TasksService {
    pub fn new(
        repository: Arc<dyn TaskRepository>,
        clock: Arc<dyn Clock>,
        id_generator: Arc<dyn IdGenerator>,
    ) -> Self {
        Self {
            repository,
            clock,
            id_generator,
        }
    }

    fn load_required(&self, id: &str) -> DomainResult<WorkItem> {
        self.repository.find_by_id(id)?.ok_or_else(|| {
            DomainError::not_found(
                "TASKS_NOT_FOUND",
                format!("WorkItem with id '{id}' was not found."),
            )
        })
    }

    fn ensure_mit_limit(&self, date: &str, exclude_id: Option<&str>) -> DomainResult<()> {
        let current_count = self.repository.count_mit_for_date(date, exclude_id)?;
        if current_count >= MAX_MIT_PER_DAY {
            return Err(DomainError::validation(
                "TASKS_MIT_LIMIT_EXCEEDED",
                format!("A day can have at most {MAX_MIT_PER_DAY} MIT tasks (BR-001)."),
            ));
        }
        Ok(())
    }
}

impl TasksModuleApi for TasksService {
    fn list_by_day(&self, date: &str) -> DomainResult<Vec<WorkItemDto>> {
        let now = self.clock.now_utc_ms();
        let items = self.repository.list_by_planned_date(date)?;
        Ok(items
            .iter()
            .map(|item| WorkItemDto::from_entity(item, now))
            .collect())
    }

    fn list_week(&self) -> DomainResult<Vec<WorkItemDto>> {
        let now = self.clock.now_utc_ms();
        let items = self.repository.list_active_all()?;
        Ok(items
            .iter()
            .map(|item| WorkItemDto::from_entity(item, now))
            .collect())
    }

    fn count_yesterday_unfinished(&self, today_date: &str) -> DomainResult<usize> {
        let unfinished = self.repository.list_unfinished_before_date(today_date)?;
        Ok(unfinished.len())
    }

    fn quick_capture(&self, request: QuickCaptureRequest) -> DomainResult<WorkItemDto> {
        let now = self.clock.now_utc_ms();
        let parsed = parse_quick_syntax(&request.raw_input);
        let use_ai = request.auto_classify.unwrap_or(true);
        let auto = auto_classify_task(&parsed.title, &parsed.tags);

        let priority = parsed
            .priority
            .unwrap_or(if use_ai { auto.priority } else { Priority::P2 });
        let default_quadrant = match request.default_quadrant.as_deref() {
            Some(raw) => Quadrant::parse(raw)?,
            None => {
                if parsed.tags.iter().any(|t| t == "someday") {
                    Quadrant::Someday
                } else if use_ai && parsed.priority.is_none() {
                    auto.quadrant
                } else {
                    match priority {
                        Priority::P1 => Quadrant::DoNow,
                        Priority::P2 => Quadrant::Schedule,
                        Priority::P3 => Quadrant::Delegate,
                        Priority::P4 => Quadrant::Eliminate,
                    }
                }
            }
        };

        let estimate_minutes = parsed.estimate_minutes.or(if use_ai {
            Some(auto.estimate_minutes)
        } else {
            None
        });
        let mut final_tags = parsed.tags.clone();
        if use_ai {
            for tag in &auto.suggested_tags {
                if !final_tags.contains(tag) {
                    final_tags.push(tag.clone());
                }
            }
        }

        let milestone_id = match parsed.milestone_hint.as_deref() {
            Some(hint) => self.repository.find_milestone_id_by_hint(hint)?,
            None => None,
        };

        let planned_date = if default_quadrant == Quadrant::Someday {
            None
        } else {
            request.planned_date
        };

        let mut item = WorkItem::create(
            self.id_generator.next_id(),
            &parsed.title,
            priority,
            default_quadrant,
            estimate_minutes,
            planned_date,
            milestone_id,
            final_tags,
            now,
        )?;
        let initial_cat = if use_ai {
            auto.category
        } else {
            TaskCategory::Personal
        };
        let waiting = if use_ai {
            auto.waiting_for_person
        } else {
            None
        };
        item.set_initial_classification(
            initial_cat,
            if use_ai { "ai" } else { "manual" },
            waiting,
            now,
        );
        // Khoa sua tay ngay cho cac gia tri nguoi dung go tuong minh (!P1, ~30m)
        if parsed.priority.is_some() {
            item.manual_set_priority(priority, now);
        }
        if parsed.estimate_minutes.is_some() {
            item.manual_set_estimate(estimate_minutes, now)?;
        }
        self.repository.save(&item)?;
        Ok(WorkItemDto::from_entity(&item, now))
    }

    fn manual_update(&self, request: ManualUpdateTaskRequest) -> DomainResult<WorkItemDto> {
        let now = self.clock.now_utc_ms();
        let mut item = self.load_required(&request.id)?;

        if let Some(ref title) = request.title {
            item.set_title(title, now)?;
        }
        if let Some(description) = request.description_md {
            item.set_description_md(description, now);
        }
        if let Some(ref raw_status) = request.status {
            item.manual_set_status(WorkStatus::parse(raw_status)?, now);
        }
        if let Some(ref raw_category) = request.category {
            item.manual_set_category(TaskCategory::parse(raw_category)?, now);
        }
        if let Some(ref raw_priority) = request.priority {
            item.manual_set_priority(Priority::parse(raw_priority)?, now);
        }
        if let Some(ref raw_quadrant) = request.quadrant {
            item.manual_set_quadrant(Quadrant::parse(raw_quadrant)?, now);
        }
        if let Some(estimate) = request.estimate_minutes {
            item.manual_set_estimate(estimate, now)?;
        }
        if let Some(planned_date) = request.planned_date {
            // Bao ve gioi han 3 MIT/ngay (BR-001) khi doi viec da gan MIT sang ngay moi
            if item.is_mit() && request.is_mit != Some(false) {
                if let Some(ref target_date) = planned_date {
                    self.ensure_mit_limit(target_date, Some(item.id()))?;
                }
            }
            item.manual_set_schedule(planned_date, now);
        }
        if let Some(timebox) = request.timebox_start_min {
            item.set_timebox_start_min(timebox, now);
        }
        if let Some(milestone_id) = request.milestone_id {
            item.set_milestone_id(milestone_id, now);
        }
        if let Some(waiting_person) = request.waiting_for_person {
            item.set_waiting_for(waiting_person, now);
        }
        if let Some(tags) = request.tags {
            item.set_tags(tags, now);
        }
        if let Some(is_mit) = request.is_mit {
            if is_mit {
                if let Some(date) = item.planned_date() {
                    self.ensure_mit_limit(date, Some(item.id()))?;
                }
            }
            item.set_is_mit(is_mit, now);
        }

        self.repository.save(&item)?;
        Ok(WorkItemDto::from_entity(&item, now))
    }

    fn unlock_field(&self, id: &str, field: &str) -> DomainResult<WorkItemDto> {
        let now = self.clock.now_utc_ms();
        let mut item = self.load_required(id)?;
        let parsed = LockableField::parse(field)?;
        item.unlock_field(parsed, now);
        self.repository.save(&item)?;
        Ok(WorkItemDto::from_entity(&item, now))
    }

    fn reclassify_unlocked(&self, id: &str) -> DomainResult<WorkItemDto> {
        let now = self.clock.now_utc_ms();
        let mut item = self.load_required(id)?;
        let auto = auto_classify_task(item.title(), item.tags());
        item.reclassify_unlocked(
            auto.category,
            auto.priority,
            auto.quadrant,
            auto.estimate_minutes,
            now,
        );
        self.repository.save(&item)?;
        Ok(WorkItemDto::from_entity(&item, now))
    }

    fn apply_ai_classification_unlocked(
        &self,
        update: AiClassificationUpdate,
    ) -> DomainResult<WorkItemDto> {
        let now = self.clock.now_utc_ms();
        let mut item = self.load_required(&update.id)?;
        item.reclassify_unlocked(
            TaskCategory::parse(&update.category)?,
            Priority::parse(&update.priority)?,
            Quadrant::parse(&update.quadrant)?,
            update.estimate_minutes.clamp(15, 480),
            now,
        );
        self.repository.save(&item)?;
        Ok(WorkItemDto::from_entity(&item, now))
    }

    fn apply_confirmed_ai_change(&self, change: ConfirmedAiChange) -> DomainResult<WorkItemDto> {
        let now = self.clock.now_utc_ms();
        let mut item = self.load_required(&change.target_work_item_id)?;
        if let Some(ref raw_p) = change.priority {
            item.apply_confirmed_priority(Priority::parse(raw_p)?, now);
        }
        if let Some(ref raw_q) = change.quadrant {
            item.apply_confirmed_quadrant(Quadrant::parse(raw_q)?, now);
        }
        if let Some(planned) = change.planned_date {
            item.apply_confirmed_planned_date(planned, now);
        }
        self.repository.save(&item)?;
        Ok(WorkItemDto::from_entity(&item, now))
    }

    fn soft_delete(&self, id: &str) -> DomainResult<()> {
        let now = self.clock.now_utc_ms();
        let mut item = self.load_required(id)?;
        item.soft_delete(now);
        self.repository.save(&item)
    }

    fn restore_soft_deleted(&self, id: &str) -> DomainResult<WorkItemDto> {
        let now = self.clock.now_utc_ms();
        let mut item = self
            .repository
            .find_by_id_including_deleted(id)?
            .ok_or_else(|| {
                DomainError::not_found(
                    "TASKS_NOT_FOUND",
                    format!("WorkItem with id '{id}' was not found."),
                )
            })?;
        item.restore_from_trash(now);
        self.repository.save(&item)?;
        Ok(WorkItemDto::from_entity(&item, now))
    }

    fn list_deleted(&self) -> DomainResult<Vec<WorkItemDto>> {
        let now = self.clock.now_utc_ms();
        let items = self.repository.list_deleted()?;
        Ok(items
            .iter()
            .map(|item| WorkItemDto::from_entity(item, now))
            .collect())
    }

    fn purge_deleted(&self, id: &str) -> DomainResult<()> {
        let cleaned = id.trim();
        if cleaned.is_empty() {
            return Err(DomainError::validation(
                "TASKS_INVALID_ID",
                "WorkItem id cannot be empty.",
            ));
        }
        self.repository.purge_by_id(cleaned)
    }

    fn purge_expired_deleted(&self, retention_days: u32) -> DomainResult<usize> {
        let retention_ms = i64::from(retention_days) * 86_400_000;
        let cutoff = self.clock.now_utc_ms().saturating_sub(retention_ms);
        self.repository.purge_deleted_older_than(cutoff)
    }

    fn rollover_yesterday(
        &self,
        before_date: &str,
        target_date: Option<&str>,
    ) -> DomainResult<RolloverResultDto> {
        let dest_date = target_date
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(before_date);
        let parts: Vec<&str> = dest_date.split('-').collect();
        let is_valid_iso = dest_date.len() == 10
            && parts.len() == 3
            && parts[0].len() == 4
            && parts[1].len() == 2
            && parts[2].len() == 2
            && parts.iter().all(|p| p.bytes().all(|b| b.is_ascii_digit()))
            && parts[1].parse::<u32>().is_ok_and(|m| (1..=12).contains(&m))
            && parts[2].parse::<u32>().is_ok_and(|d| (1..=31).contains(&d));
        if !is_valid_iso {
            return Err(DomainError::validation(
                "TASK_INVALID_DATE",
                format!("Invalid target date '{dest_date}'. Expected YYYY-MM-DD."),
            ));
        }

        let now = self.clock.now_utc_ms();
        let unfinished = self.repository.list_unfinished_before_date(before_date)?;
        let mut moved_count = 0;
        for mut item in unfinished {
            item.rollover_to_date(dest_date.to_string(), now);
            self.repository.save(&item)?;
            moved_count += 1;
        }
        Ok(RolloverResultDto { moved_count })
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use std::collections::HashMap;
    use std::sync::Mutex;

    use planflow_building_blocks_domain::{ErrorKind, FixedClock};

    use super::*;

    struct InMemoryRepo {
        items: Mutex<HashMap<String, WorkItem>>,
    }

    impl InMemoryRepo {
        fn new() -> Self {
            Self {
                items: Mutex::new(HashMap::new()),
            }
        }
    }

    impl TaskRepository for InMemoryRepo {
        fn save(&self, item: &WorkItem) -> DomainResult<()> {
            self.items
                .lock()
                .unwrap()
                .insert(item.id().to_string(), item.clone());
            Ok(())
        }

        fn find_by_id(&self, id: &str) -> DomainResult<Option<WorkItem>> {
            Ok(self
                .items
                .lock()
                .unwrap()
                .get(id)
                .filter(|x| x.deleted_at_utc().is_none())
                .cloned())
        }

        fn find_by_id_including_deleted(&self, id: &str) -> DomainResult<Option<WorkItem>> {
            Ok(self.items.lock().unwrap().get(id).cloned())
        }

        fn list_by_planned_date(&self, date: &str) -> DomainResult<Vec<WorkItem>> {
            Ok(self
                .items
                .lock()
                .unwrap()
                .values()
                .filter(|x| x.deleted_at_utc().is_none() && x.planned_date() == Some(date))
                .cloned()
                .collect())
        }

        fn list_active_all(&self) -> DomainResult<Vec<WorkItem>> {
            Ok(self
                .items
                .lock()
                .unwrap()
                .values()
                .filter(|x| x.deleted_at_utc().is_none())
                .cloned()
                .collect())
        }

        fn list_unfinished_before_date(&self, date: &str) -> DomainResult<Vec<WorkItem>> {
            Ok(self
                .items
                .lock()
                .unwrap()
                .values()
                .filter(|x| {
                    x.deleted_at_utc().is_none()
                        && x.status() != WorkStatus::Done
                        && x.status() != WorkStatus::Archived
                        && x.planned_date().is_some_and(|d| d < date)
                })
                .cloned()
                .collect())
        }

        fn count_mit_for_date(&self, date: &str, exclude_id: Option<&str>) -> DomainResult<usize> {
            Ok(self
                .items
                .lock()
                .unwrap()
                .values()
                .filter(|x| {
                    x.deleted_at_utc().is_none()
                        && x.is_mit()
                        && x.planned_date() == Some(date)
                        && exclude_id != Some(x.id())
                })
                .count())
        }

        fn find_milestone_id_by_hint(&self, _hint: &str) -> DomainResult<Option<String>> {
            Ok(None)
        }

        fn list_deleted(&self) -> DomainResult<Vec<WorkItem>> {
            Ok(self
                .items
                .lock()
                .unwrap()
                .values()
                .filter(|x| x.deleted_at_utc().is_some())
                .cloned()
                .collect())
        }

        fn purge_by_id(&self, id: &str) -> DomainResult<()> {
            let mut guard = self.items.lock().unwrap();
            if guard.get(id).is_some_and(|x| x.deleted_at_utc().is_some()) {
                guard.remove(id);
            }
            Ok(())
        }

        fn purge_deleted_older_than(&self, cutoff_utc_ms: i64) -> DomainResult<usize> {
            let mut guard = self.items.lock().unwrap();
            let before = guard.len();
            guard.retain(|_, v| !v.deleted_at_utc().is_some_and(|ts| ts < cutoff_utc_ms));
            Ok(before - guard.len())
        }
    }

    struct SeqIds(Mutex<u64>);

    impl IdGenerator for SeqIds {
        fn next_id(&self) -> String {
            let mut g = self.0.lock().unwrap();
            *g += 1;
            format!("w-{}", *g)
        }
    }

    // Traceability: FR-005, BR-001, TC-015
    #[test]
    fn enforces_max_three_mit_tasks_per_day() {
        let svc = TasksService::new(
            Arc::new(InMemoryRepo::new()),
            Arc::new(FixedClock::new(10_000)),
            Arc::new(SeqIds(Mutex::new(0))),
        );

        let mut ids = Vec::new();
        for i in 1..=4 {
            let item = svc
                .quick_capture(QuickCaptureRequest {
                    raw_input: format!("Task {i} !P1 ~30m"),
                    planned_date: Some("2026-12-30".to_string()),
                    default_quadrant: None,
                    auto_classify: Some(true),
                })
                .unwrap();
            ids.push(item.id);
        }

        for id in &ids[..3] {
            svc.manual_update(ManualUpdateTaskRequest {
                id: id.clone(),
                is_mit: Some(true),
                ..Default::default()
            })
            .unwrap();
        }

        let err = svc
            .manual_update(ManualUpdateTaskRequest {
                id: ids[3].clone(),
                is_mit: Some(true),
                ..Default::default()
            })
            .unwrap_err();
        assert_eq!(err.kind(), ErrorKind::Validation);
        assert_eq!(err.code(), "TASKS_MIT_LIMIT_EXCEEDED");
    }

    // Traceability: FR-004, UC-004, TC-007
    #[test]
    fn calculates_waiting_days_accurately_for_delegated_task() {
        let day_ms: i64 = 86_400_000;
        let repo = Arc::new(InMemoryRepo::new());
        let ids = Arc::new(SeqIds(Mutex::new(0)));

        let svc_day0 = TasksService::new(
            Arc::clone(&repo) as Arc<dyn TaskRepository>,
            Arc::new(FixedClock::new(1_700_000_000_000)),
            Arc::clone(&ids) as Arc<dyn IdGenerator>,
        );
        let created = svc_day0
            .quick_capture(QuickCaptureRequest {
                raw_input: "Ask API contract !P3 ~20m".to_string(),
                planned_date: Some("2026-12-26".to_string()),
                default_quadrant: Some("delegate".to_string()),
                auto_classify: Some(false),
            })
            .unwrap();

        svc_day0
            .manual_update(ManualUpdateTaskRequest {
                id: created.id,
                waiting_for_person: Some(Some("@Minh".to_string())),
                ..Default::default()
            })
            .unwrap();

        let svc_day4 = TasksService::new(
            repo,
            Arc::new(FixedClock::new(1_700_000_000_000 + 4 * day_ms)),
            ids,
        );
        let all = svc_day4.list_week().unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].waiting_for_person.as_deref(), Some("Minh"));
        assert_eq!(all[0].waiting_days, Some(4));
    }

    // Traceability: BR-002, Kieu A Auto-Classify + Reclassify Unlocked + Undo Restore
    #[test]
    fn reclassify_respects_manual_locks_and_restore_recovers_deleted_task() {
        let svc = TasksService::new(
            Arc::new(InMemoryRepo::new()),
            Arc::new(FixedClock::new(20_000)),
            Arc::new(SeqIds(Mutex::new(0))),
        );

        let created = svc
            .quick_capture(QuickCaptureRequest {
                raw_input: "Đóng tiền điện tháng 12".to_string(),
                planned_date: Some("2026-12-30".to_string()),
                default_quadrant: None,
                auto_classify: Some(true),
            })
            .unwrap();
        assert_eq!(created.category, "finance");
        assert_eq!(created.classified_by, "ai");

        // Nguoi dung doi tay sang nhom personal -> khoa category
        let updated = svc
            .manual_update(ManualUpdateTaskRequest {
                id: created.id.clone(),
                category: Some("personal".to_string()),
                ..Default::default()
            })
            .unwrap();
        assert!(updated.locked_fields.contains(&"category".to_string()));

        // AI phan lai: giu nguyen category da khoa, van cap nhat truong chua khoa
        let reclassified = svc.reclassify_unlocked(&created.id).unwrap();
        assert_eq!(reclassified.category, "personal");

        // Xoa mem roi Hoan tac (Lucian #435 Undo)
        svc.soft_delete(&created.id).unwrap();
        assert!(svc.list_by_day("2026-12-30").unwrap().is_empty());
        let restored = svc.restore_soft_deleted(&created.id).unwrap();
        assert_eq!(restored.id, created.id);
        assert_eq!(svc.list_by_day("2026-12-30").unwrap().len(), 1);
    }

    // Traceability: BR-004, BK3, TC-019
    #[test]
    fn purge_expired_deleted_removes_only_items_older_than_retention_window() {
        let day_ms: i64 = 86_400_000;
        let repo = Arc::new(InMemoryRepo::new());
        let ids = Arc::new(SeqIds(Mutex::new(0)));

        let svc_old = TasksService::new(
            Arc::clone(&repo) as Arc<dyn TaskRepository>,
            Arc::new(FixedClock::new(1_000 * day_ms)),
            Arc::clone(&ids) as Arc<dyn IdGenerator>,
        );
        let old_task = svc_old
            .quick_capture(QuickCaptureRequest {
                raw_input: "Old task to purge".to_string(),
                planned_date: Some("2026-11-01".to_string()),
                default_quadrant: None,
                auto_classify: Some(false),
            })
            .unwrap();
        svc_old.soft_delete(&old_task.id).unwrap();

        let svc_recent = TasksService::new(
            Arc::clone(&repo) as Arc<dyn TaskRepository>,
            Arc::new(FixedClock::new(1_025 * day_ms)),
            Arc::clone(&ids) as Arc<dyn IdGenerator>,
        );
        let recent_task = svc_recent
            .quick_capture(QuickCaptureRequest {
                raw_input: "Recent deleted task".to_string(),
                planned_date: Some("2026-12-20".to_string()),
                default_quadrant: None,
                auto_classify: Some(false),
            })
            .unwrap();
        svc_recent.soft_delete(&recent_task.id).unwrap();

        let svc_now = TasksService::new(repo, Arc::new(FixedClock::new(1_035 * day_ms)), ids);
        assert_eq!(svc_now.list_deleted().unwrap().len(), 2);

        let purged = svc_now.purge_expired_deleted(30).unwrap();
        assert_eq!(purged, 1);

        let remaining = svc_now.list_deleted().unwrap();
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].id, recent_task.id);
    }

    #[test]
    fn rollover_yesterday_moves_only_items_before_cutoff_to_custom_target_date() {
        let repo = Arc::new(InMemoryRepo::new());
        let svc = TasksService::new(
            Arc::clone(&repo) as Arc<dyn TaskRepository>,
            Arc::new(FixedClock::new(50_000)),
            Arc::new(SeqIds(Mutex::new(0))),
        );

        let t1 = svc
            .quick_capture(QuickCaptureRequest {
                raw_input: "Viec cu ngay 1".to_string(),
                planned_date: Some("2027-01-01".to_string()),
                default_quadrant: None,
                auto_classify: Some(false),
            })
            .unwrap();
        svc.manual_update(ManualUpdateTaskRequest {
            id: t1.id.clone(),
            timebox_start_min: Some(Some(540)),
            ..Default::default()
        })
        .unwrap();

        let t2 = svc
            .quick_capture(QuickCaptureRequest {
                raw_input: "Viec cu ngay 2".to_string(),
                planned_date: Some("2027-01-02".to_string()),
                default_quadrant: None,
                auto_classify: Some(false),
            })
            .unwrap();

        let t3 = svc
            .quick_capture(QuickCaptureRequest {
                raw_input: "Viec ngay dang xem".to_string(),
                planned_date: Some("2027-01-03".to_string()),
                default_quadrant: None,
                auto_classify: Some(false),
            })
            .unwrap();

        let res = svc
            .rollover_yesterday("2027-01-03", Some("2027-01-05"))
            .unwrap();
        assert_eq!(res.moved_count, 2);

        let dest_items = svc.list_by_day("2027-01-05").unwrap();
        assert_eq!(dest_items.len(), 2);
        let moved_t1 = dest_items.iter().find(|i| i.id == t1.id).unwrap();
        assert_eq!(moved_t1.planned_date.as_deref(), Some("2027-01-05"));
        assert_eq!(moved_t1.timebox_start_min, None);
        assert!(dest_items.iter().any(|i| i.id == t2.id));

        let day3_items = svc.list_by_day("2027-01-03").unwrap();
        assert_eq!(day3_items.len(), 1);
        assert_eq!(day3_items[0].id, t3.id);

        let invalid = svc.rollover_yesterday("2027-01-03", Some("05/01/2027"));
        assert!(invalid.is_err());
    }
}
