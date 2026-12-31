// Lop Application module Milestones: DTOs, MilestonesModuleApi va MilestonesService
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use planflow_building_blocks_domain::{Clock, DomainError, DomainResult};
use planflow_milestones_domain::{
    Milestone, MilestoneKind, MilestoneRepository, MilestoneStatus, MilestoneWithStats,
};

pub trait MilestoneIdGenerator: Send + Sync {
    fn next_id(&self) -> String;
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct CreateMilestoneRequest {
    pub title: String,
    pub kind: String,
    pub target_date: String,
    pub is_lunar: Option<bool>,
    pub color_hex: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
pub struct UpdateMilestoneRequest {
    pub id: String,
    pub title: Option<String>,
    pub kind: Option<String>,
    pub target_date: Option<String>,
    pub status: Option<String>,
    pub color_hex: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct MilestoneDto {
    pub id: String,
    pub title: String,
    pub kind: String,
    pub target_date: String,
    pub is_lunar: bool,
    pub color_hex: String,
    pub status: String,
    pub total_tasks: usize,
    pub completed_tasks: usize,
    pub progress_pct: u8,
    pub created_at_utc: i64,
    pub updated_at_utc: i64,
}

impl MilestoneDto {
    fn from_with_stats(item: &MilestoneWithStats) -> Self {
        let progress_pct = match (item.completed_tasks * 100).checked_div(item.total_tasks) {
            Some(pct) => u8::try_from(pct.min(100)).unwrap_or(100),
            None => {
                if item.milestone.status() == MilestoneStatus::Completed {
                    100
                } else {
                    0
                }
            }
        };

        Self {
            id: item.milestone.id().to_string(),
            title: item.milestone.title().to_string(),
            kind: item.milestone.kind().as_str().to_string(),
            target_date: item.milestone.target_date().to_string(),
            is_lunar: item.milestone.is_lunar(),
            color_hex: item.milestone.color_hex().to_string(),
            status: item.milestone.status().as_str().to_string(),
            total_tasks: item.total_tasks,
            completed_tasks: item.completed_tasks,
            progress_pct,
            created_at_utc: item.milestone.created_at_utc(),
            updated_at_utc: item.milestone.updated_at_utc(),
        }
    }
}

pub trait MilestonesModuleApi: Send + Sync {
    fn list_milestones(&self) -> DomainResult<Vec<MilestoneDto>>;
    fn create_milestone(&self, request: CreateMilestoneRequest) -> DomainResult<MilestoneDto>;
    fn update_milestone(&self, request: UpdateMilestoneRequest) -> DomainResult<MilestoneDto>;
    fn soft_delete_milestone(&self, id: &str) -> DomainResult<()>;
    fn list_deleted_milestones(&self) -> DomainResult<Vec<MilestoneDto>>;
    fn restore_milestone(&self, id: &str) -> DomainResult<MilestoneDto>;
    fn purge_milestone(&self, id: &str) -> DomainResult<()>;
    fn purge_expired_deleted(&self, retention_days: u32) -> DomainResult<usize>;
}

pub struct MilestonesService {
    repository: Arc<dyn MilestoneRepository>,
    clock: Arc<dyn Clock>,
    id_generator: Arc<dyn MilestoneIdGenerator>,
}

impl std::fmt::Debug for MilestonesService {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("MilestonesService").finish_non_exhaustive()
    }
}

impl MilestonesService {
    pub fn new(
        repository: Arc<dyn MilestoneRepository>,
        clock: Arc<dyn Clock>,
        id_generator: Arc<dyn MilestoneIdGenerator>,
    ) -> Self {
        Self {
            repository,
            clock,
            id_generator,
        }
    }
}

impl MilestonesModuleApi for MilestonesService {
    fn list_milestones(&self) -> DomainResult<Vec<MilestoneDto>> {
        let items = self.repository.list_active_with_stats()?;
        Ok(items.iter().map(MilestoneDto::from_with_stats).collect())
    }

    fn create_milestone(&self, request: CreateMilestoneRequest) -> DomainResult<MilestoneDto> {
        let now = self.clock.now_utc_ms();
        let kind = MilestoneKind::parse(&request.kind)?;
        let milestone = Milestone::create(
            self.id_generator.next_id(),
            &request.title,
            kind,
            &request.target_date,
            request.is_lunar.unwrap_or(false),
            request.color_hex,
            now,
        )?;
        self.repository.save(&milestone)?;
        Ok(MilestoneDto::from_with_stats(&MilestoneWithStats {
            milestone,
            total_tasks: 0,
            completed_tasks: 0,
        }))
    }

    fn update_milestone(&self, request: UpdateMilestoneRequest) -> DomainResult<MilestoneDto> {
        let now = self.clock.now_utc_ms();
        let mut milestone = self.repository.find_by_id(&request.id)?.ok_or_else(|| {
            DomainError::not_found(
                "MILESTONES_NOT_FOUND",
                format!("Milestone '{}' was not found.", request.id),
            )
        })?;
        let kind = request
            .kind
            .as_deref()
            .map(MilestoneKind::parse)
            .transpose()?;
        let status = request
            .status
            .as_deref()
            .map(MilestoneStatus::parse)
            .transpose()?;

        milestone.update(
            request.title.as_deref(),
            kind,
            request.target_date.as_deref(),
            status,
            request.color_hex,
            now,
        )?;
        self.repository.save(&milestone)?;

        let all = self.repository.list_active_with_stats()?;
        if let Some(found) = all.iter().find(|x| x.milestone.id() == milestone.id()) {
            return Ok(MilestoneDto::from_with_stats(found));
        }
        Ok(MilestoneDto::from_with_stats(&MilestoneWithStats {
            milestone,
            total_tasks: 0,
            completed_tasks: 0,
        }))
    }

    fn soft_delete_milestone(&self, id: &str) -> DomainResult<()> {
        let now = self.clock.now_utc_ms();
        let mut milestone = self.repository.find_by_id(id)?.ok_or_else(|| {
            DomainError::not_found(
                "MILESTONES_NOT_FOUND",
                format!("Milestone '{id}' was not found."),
            )
        })?;
        milestone.soft_delete(now);
        self.repository.save(&milestone)
    }

    fn list_deleted_milestones(&self) -> DomainResult<Vec<MilestoneDto>> {
        let deleted = self.repository.list_deleted()?;
        Ok(deleted
            .into_iter()
            .map(|milestone| {
                MilestoneDto::from_with_stats(&MilestoneWithStats {
                    milestone,
                    total_tasks: 0,
                    completed_tasks: 0,
                })
            })
            .collect())
    }

    fn restore_milestone(&self, id: &str) -> DomainResult<MilestoneDto> {
        let now = self.clock.now_utc_ms();
        let mut milestone = self
            .repository
            .find_by_id_including_deleted(id)?
            .ok_or_else(|| {
                DomainError::not_found(
                    "MILESTONES_NOT_FOUND",
                    format!("Milestone '{id}' was not found."),
                )
            })?;
        milestone.restore(now);
        self.repository.save(&milestone)?;
        let all = self.repository.list_active_with_stats()?;
        if let Some(found) = all.iter().find(|x| x.milestone.id() == milestone.id()) {
            return Ok(MilestoneDto::from_with_stats(found));
        }
        Ok(MilestoneDto::from_with_stats(&MilestoneWithStats {
            milestone,
            total_tasks: 0,
            completed_tasks: 0,
        }))
    }

    fn purge_milestone(&self, id: &str) -> DomainResult<()> {
        let cleaned = id.trim();
        if cleaned.is_empty() {
            return Err(DomainError::validation(
                "MILESTONES_INVALID_ID",
                "Milestone id cannot be empty.",
            ));
        }
        self.repository.purge_by_id(cleaned)
    }

    fn purge_expired_deleted(&self, retention_days: u32) -> DomainResult<usize> {
        let retention_ms = i64::from(retention_days) * 86_400_000;
        let cutoff = self.clock.now_utc_ms().saturating_sub(retention_ms);
        self.repository.purge_deleted_older_than(cutoff)
    }
}
