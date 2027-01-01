"""Summarize the owner's Jan 1 Dot export locally, without uploading raw rows."""
from datetime import datetime
from math import ceil
from statistics import mean, median
import sys, json, re

def summary(rows):
    def numbers(pattern):
        return sorted(float(m[1]) for r in rows for v in r["values"]
                      if (m:=re.fullmatch(pattern,v)))
    rtt=numbers(r"(\d+) ms round trip")
    fps=numbers(r"([\d.]+) fps decoded")
    return dict(samples=len(rows), rtt_count=len(rtt), rtt50=median(rtt),
                rtt95=rtt[ceil(.95*len(rtt))-1], mean_fps=round(mean(fps),3),
                max_fps=max(fps),kbps50=median(numbers(r"(\d+) kbps video")),
                codec_rows=sum(any("motion frames" in v for v in r["values"]) for r in rows),
                stale2s=sum(n>2000 for n in numbers(r"(\d+) ms since last submitted frame")))

with open(sys.argv[1],encoding="utf8") as f:
    rows=[json.loads(x) for x in f if x.strip()]
assert all(r['build']=='Remoq v1.21.1 · 95061d8' for r in rows)
motion=[r for r in rows if "2027-01-01T17:28:57"<=r["at"]<"2027-01-01T17:29:52"]
print("Overall",summary(rows))
print("Motion",summary(motion))
print("464×261 samples",sum("464 × 261" in r["values"] for r in motion))
print("Transport changes",sum(a["transport"]!=b["transport"] for a,b in zip(rows,rows[1:])))
print("Rows with matching host build",sum(r.get("hostBuild")=="1.21.1 · 95061d8" for r in rows))
