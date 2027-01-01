use planflow_building_blocks_domain::DomainResult;

use crate::{
    AiClassificationUpdate, ConfirmedAiChange, ManualUpdateTaskRequest, QuickCaptureRequest,
    RolloverResultDto, WorkItemDto,
};

// Hop dong cong khai duy nhat de module khac (nhu ai_review) hoac tang Host goi vao Tasks
pub trait TasksModuleApi: Send + Sync {
    fn list_by_day(&self, date: &str) -> DomainResult<Vec<WorkItemDto>>;
    fn list_week(&self) -> DomainResult<Vec<WorkItemDto>>;
    fn count_yesterday_unfinished(&self, today_date: &str) -> DomainResult<usize>;
    fn quick_capture(&self, request: QuickCaptureRequest) -> DomainResult<WorkItemDto>;
    fn manual_update(&self, request: ManualUpdateTaskRequest) -> DomainResult<WorkItemDto>;
    fn unlock_field(&self, id: &str, field: &str) -> DomainResult<WorkItemDto>;
    fn reclassify_unlocked(&self, id: &str) -> DomainResult<WorkItemDto>;
    fn apply_ai_classification_unlocked(
        &self,
        update: AiClassificationUpdate,
    ) -> DomainResult<WorkItemDto>;
    fn apply_confirmed_ai_change(&self, change: ConfirmedAiChange) -> DomainResult<WorkItemDto>;
    fn soft_delete(&self, id: &str) -> DomainResult<()>;
    fn restore_soft_deleted(&self, id: &str) -> DomainResult<WorkItemDto>;
    fn list_deleted(&self) -> DomainResult<Vec<WorkItemDto>>;
    fn purge_deleted(&self, id: &str) -> DomainResult<()>;
    fn purge_expired_deleted(&self, retention_days: u32) -> DomainResult<usize>;
    fn rollover_yesterday(
        &self,
        before_date: &str,
        target_date: Option<&str>,
    ) -> DomainResult<RolloverResultDto>;
}
