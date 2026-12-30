// Lop Application module Tasks: Services, DTOs va Public Trait TasksModuleApi
pub mod api;
pub mod dto;
pub mod service;

pub use api::TasksModuleApi;
pub use dto::{
    AiClassificationUpdate, ConfirmedAiChange, ManualUpdateTaskRequest, QuickCaptureRequest,
    RolloverResultDto, WorkItemDto,
};
pub use service::{IdGenerator, TasksService};
