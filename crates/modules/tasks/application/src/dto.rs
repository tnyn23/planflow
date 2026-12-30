use serde::{Deserialize, Deserializer, Serialize};

use planflow_tasks_domain::{LockableField, WorkItem};

const MS_PER_DAY: i64 = 86_400_000;

// Phan biet truong khong truyen (None) voi truong gui tuong minh la null (Some(None)) trong JSON
fn deserialize_nullable<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Ok(Some(Option::deserialize(deserializer)?))
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct QuickCaptureRequest {
    pub raw_input: String,
    pub planned_date: Option<String>,
    pub default_quadrant: Option<String>,
    #[serde(default)]
    pub auto_classify: Option<bool>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
pub struct ManualUpdateTaskRequest {
    pub id: String,
    pub title: Option<String>,
    pub description_md: Option<String>,
    pub status: Option<String>,
    pub category: Option<String>,
    pub priority: Option<String>,
    pub quadrant: Option<String>,
    pub is_mit: Option<bool>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    pub estimate_minutes: Option<Option<i32>>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    pub planned_date: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    pub timebox_start_min: Option<Option<i32>>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    pub milestone_id: Option<Option<String>>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    pub waiting_for_person: Option<Option<String>>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ConfirmedAiChange {
    pub target_work_item_id: String,
    pub priority: Option<String>,
    pub quadrant: Option<String>,
    #[serde(default, deserialize_with = "deserialize_nullable")]
    pub planned_date: Option<Option<String>>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct AiClassificationUpdate {
    pub id: String,
    pub category: String,
    pub priority: String,
    pub quadrant: String,
    pub estimate_minutes: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct RolloverResultDto {
    pub moved_count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct WorkItemDto {
    pub id: String,
    pub milestone_id: Option<String>,
    pub title: String,
    pub description_md: String,
    pub status: String,
    pub category: String,
    pub classified_by: String,
    pub priority: String,
    pub quadrant: String,
    pub is_mit: bool,
    pub estimate_minutes: Option<i32>,
    pub planned_date: Option<String>,
    pub timebox_start_min: Option<i32>,
    pub waiting_for_person: Option<String>,
    pub waiting_since_utc: Option<i64>,
    pub waiting_days: Option<i64>,
    pub tags: Vec<String>,
    pub manual_override_mask: u32,
    pub locked_fields: Vec<String>,
    pub created_at_utc: i64,
    pub updated_at_utc: i64,
}

impl WorkItemDto {
    pub fn from_entity(item: &WorkItem, now_utc_ms: i64) -> Self {
        let mask = item.manual_override_mask();
        let mut locked_fields = Vec::new();
        for (field, name) in [
            (LockableField::Priority, "priority"),
            (LockableField::Quadrant, "quadrant"),
            (LockableField::Estimate, "estimate_minutes"),
            (LockableField::Schedule, "planned_date"),
            (LockableField::Status, "status"),
            (LockableField::Category, "category"),
        ] {
            if mask.is_locked(field) {
                locked_fields.push(name.to_string());
            }
        }

        let waiting_days = match (item.waiting_for_person(), item.waiting_since_utc()) {
            (Some(_), Some(since)) => Some(((now_utc_ms - since).max(0)) / MS_PER_DAY),
            _ => None,
        };

        Self {
            id: item.id().to_string(),
            milestone_id: item.milestone_id().map(ToString::to_string),
            title: item.title().to_string(),
            description_md: item.description_md().to_string(),
            status: item.status().as_str().to_string(),
            category: item.category().as_str().to_string(),
            classified_by: item.classified_by().to_string(),
            priority: item.priority().as_str().to_string(),
            quadrant: item.quadrant().as_str().to_string(),
            is_mit: item.is_mit(),
            estimate_minutes: item.estimate_minutes(),
            planned_date: item.planned_date().map(ToString::to_string),
            timebox_start_min: item.timebox_start_min(),
            waiting_for_person: item.waiting_for_person().map(ToString::to_string),
            waiting_since_utc: item.waiting_since_utc(),
            waiting_days,
            tags: item.tags().to_vec(),
            manual_override_mask: mask.bits(),
            locked_fields,
            created_at_utc: item.created_at_utc(),
            updated_at_utc: item.updated_at_utc(),
        }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn manual_update_distinguishes_omitted_fields_from_explicit_null() {
        let req: ManualUpdateTaskRequest = serde_json::from_str(
            r#"{"id":"w-1","waiting_for_person":null,"planned_date":"2026-12-31"}"#,
        )
        .unwrap();
        assert_eq!(req.waiting_for_person, Some(None));
        assert_eq!(req.planned_date, Some(Some("2026-12-31".to_string())));
        assert_eq!(req.estimate_minutes, None);
    }
}
