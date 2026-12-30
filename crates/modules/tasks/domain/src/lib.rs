// Lop Domain module Tasks: WorkItem, BR-001, BR-002 ManualOverrideMask, QuickSyntaxParser
pub mod quick_syntax;
pub mod repository;
pub mod work_item;

pub use quick_syntax::{
    auto_classify_task, parse_quick_syntax, AutoClassifiedTask, ParsedQuickTask,
};
pub use repository::TaskRepository;
pub use work_item::{
    LockableField, ManualOverrideMask, Priority, Quadrant, TaskCategory, WorkItem,
    WorkItemSnapshot, WorkStatus, MAX_ESTIMATE_MINUTES, MAX_MIT_PER_DAY, MAX_TITLE_LENGTH,
    MIN_ESTIMATE_MINUTES,
};
