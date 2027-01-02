"""Read the private Dot export locally. Emit aggregate data only."""
import collections
import json
import math
import re
import statistics
import sys
from datetime import datetime

def summarize(rows):
    def values(suffix):
        return sorted(float(m[1]) for row in rows for word in row["values"]
                      if (m := re.fullmatch(r"([0-9.]+) " + re.escape(suffix), word)))
    def stats(series):
        if not series:
            return None
        return [len(series), round(statistics.mean(series), 3), statistics.median(series),
                series[math.ceil(.95 * len(series))-1], series[math.ceil(.99 * len(series))-1], series[-1]]
    groups = collections.defaultdict(list)
    for row in rows:
        groups[row['transport']].append(row)
    seen = sum(max((int(v.split()[0]) for r in epoch for v in r['values']
                    if v.endswith(" B encrypted " + side)), default=0)
               for epoch in groups.values() for side in ("sent", "received"))
    return {
        "samples": len(rows),
        "seconds": (datetime.fromisoformat(rows[-1]['at'].replace('Z','+00:00')) -
                    datetime.fromisoformat(rows[0]['at'].replace('Z','+00:00'))).total_seconds(),
        "changes":sum(a["transport"]!=b["transport"] for a,b in zip(rows,rows[1:])),
        "encrypted_min_bytes":seen,
        "sizes":dict(collections.Counter(v for r in rows for v in r["values"]
                                          if re.fullmatch(r"\d+ × \d+",v))),
        "motion_rows":sum(any(v.endswith(" motion frames") for v in r["values"]) for r in rows),
        **{key:stats(values(key)) for key in (
            "fps decoded","fps presented","kbps video","ms round trip",
            "ms last keyboard receipt RTT","ms last host input call",
            "ms since last submitted frame","ms average decode and submit")}
    }

if __name__ == "__main__":
    with open(sys.argv[1], encoding="utf8") as f:
        rows=[json.loads(line) for line in f if line.strip()]
    assert len(rows)==1150 and all(a['at']<b['at'] for a,b in zip(rows,rows[1:]))
    assert all(r['build']=="Remoq v1.21.2 · 35cb5c6" for r in rows)
    assert {r.get("hostBuild") for r in rows if r.get("hostBuild")}=={"1.21.2 · b0c7708"}
    def interval(start,stop):
        return [r for r in rows if start<=r["at"][11:19]<=stop]
    windows={"independent":rows[:713],"qa":rows[:873],"extended":rows,
             "youtube":interval("20:20:23","20:20:56"),"ufo":interval("20:22:42","20:24:04"),
             "epoch5":[r for r in rows if r["transport"]==5]}
    print(json.dumps({"columns":["n","mean","median","p95","p99","max"],
                      **{name:{k:v for k,v in summarize(part).items()
                               if k!="encrypted_min_bytes" or part[0] is rows[0]}
                         for name,part in windows.items()}},indent=2))
