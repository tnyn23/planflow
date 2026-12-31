use planflow_building_blocks_domain::DomainResult;

use crate::WorkItem;

// Port chuyen biet cho WorkItem (khong tao Generic Repository)
pub trait TaskRepository: Send + Sync {
    fn save(&self, item: &WorkItem) -> DomainResult<()>;
    fn find_by_id(&self, id: &str) -> DomainResult<Option<WorkItem>>;
    fn find_by_id_including_deleted(&self, id: &str) -> DomainResult<Option<WorkItem>>;
    fn list_by_planned_date(&self, date: &str) -> DomainResult<Vec<WorkItem>>;
    fn list_active_all(&self) -> DomainResult<Vec<WorkItem>>;
    fn list_unfinished_before_date(&self, date: &str) -> DomainResult<Vec<WorkItem>>;
    fn count_mit_for_date(&self, date: &str, exclude_id: Option<&str>) -> DomainResult<usize>;
    fn find_milestone_id_by_hint(&self, hint: &str) -> DomainResult<Option<String>>;
    fn list_deleted(&self) -> DomainResult<Vec<WorkItem>>;
    fn purge_by_id(&self, id: &str) -> DomainResult<()>;
    fn purge_deleted_older_than(&self, cutoff_utc_ms: i64) -> DomainResult<usize>;
}
