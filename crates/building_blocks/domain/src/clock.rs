use std::time::{SystemTime, UNIX_EPOCH};

// Truu tuong hoa dong ho UTC de unit test luon on dinh
pub trait Clock: Send + Sync {
    fn now_utc_ms(&self) -> i64;
}

#[derive(Debug, Default, Clone, Copy)]
pub struct SystemClock;

impl Clock for SystemClock {
    fn now_utc_ms(&self) -> i64 {
        match SystemTime::now().duration_since(UNIX_EPOCH) {
            Ok(duration) => i64::try_from(duration.as_millis()).unwrap_or(i64::MAX),
            Err(_) => 0,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct FixedClock {
    timestamp_ms: i64,
}

impl FixedClock {
    pub const fn new(timestamp_ms: i64) -> Self {
        Self { timestamp_ms }
    }
}

impl Clock for FixedClock {
    fn now_utc_ms(&self) -> i64 {
        self.timestamp_ms
    }
}
