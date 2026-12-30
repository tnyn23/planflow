// Shared Kernel lop Domain: 0 crate ben ngoai (thuan std)
pub mod clock;
pub mod error;

pub use clock::{Clock, FixedClock, SystemClock};
pub use error::{DomainError, DomainResult, ErrorKind};
