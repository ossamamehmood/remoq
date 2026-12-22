// Synthetic data only. Exercise the actual desktop's loopback handoff.
#[path = "../../../crates/remoq-cli/src/handoff.rs"]
mod handoff;
fn main() {
    for host in [true, false] {
        let body = format!(
            r#"{{"host":{host},"role":"AI Agent","id":"0123456789abcdef0123","secret":"0123456789abcdef0123456789abcdef"}}"#
        );
        println!("{}", handoff::serve("a".repeat(48), body).unwrap());
    }
    std::thread::sleep(std::time::Duration::from_secs(50));
}
