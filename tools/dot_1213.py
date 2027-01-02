"""Validate sanitized Dot workload samples against the supplied CSV, offline."""
import csv
import json
import statistics
import sys
from pathlib import Path


def check(directory):
    root = Path(directory)
    with next(root.glob("*1.21.3*jsonl")).open(encoding="utf-8-sig") as raw:
        rows = [json.loads(line) for line in raw if line.strip()]
    with next(root.glob("*1.21.3*csv")).open(encoding="utf-8-sig") as summary:
        table = {r["workload"]: r for r in csv.DictReader(summary)}
    assert len(rows) == 1261 and len(set(r["transport"] for r in rows)) == 12
    assert {r["build"] for r in rows} == {"Remoq v1.21.3 · 0ce37c2"}
    for workload in ("overall", "independent", "TestUFO maximized",
                     "YouTube 1080p60 windowed", "YouTube 1080p60 fullscreen"):
        ref = table[workload]
        group = [r["values"] for r in rows if ref["start_time"] <= r["at"] <= ref["end_time"]]
        assert len(group) == int(ref["sample_count"])
        def metric(label):
            return [float(s.split()[0]) for values in group for s in values if label in s]
        for label, key in (("fps decoded", "decoded"), ("fps presented", "presented")):
            assert abs(statistics.mean(metric(label))-float(ref[key+"_fps_mean"])) <= .0051
        rtt = metric("ms round trip")
        assert statistics.median(rtt) == float(ref["rtt_p50_ms"])
        assert abs(statistics.quantiles(rtt, n=100, method="inclusive")[94]-float(ref["rtt_p95_ms"])) < .01
        if workload == "TestUFO maximized":
            assert all("462 × 260" in values for values in group)
            assert statistics.median(metric("ms sender pacing")) == 3332
            assert max(metric("ms sender backpressure")) == 0
            assert [metric("encoder restarts")[i] for i in (0,-1)] == [10, 18]
        print(workload, len(group), "samples checked")


if __name__ == "__main__":
    check(sys.argv[1])
