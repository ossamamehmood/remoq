"""Offline Remoq handoff and evidence checks. Python 3.9+."""
import argparse
import datetime
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs/memory"
LEDGER = DOCS / "state.json"


def git(*args):
    try:
        return subprocess.run(["git", *args], cwd=ROOT, capture_output=True,
                              text=True, check=False)
    except FileNotFoundError:
        return None


def validate(state):
    datetime.date.fromisoformat(state["as_of"])
    field, candidate = state["field"], state["candidate"]
    errors = []
    for revision in [field["guest"], candidate["revision"], field["host"]]:
        if revision is not None and not re.fullmatch("[0-9a-f]{7,40}", revision):
            errors.append("Invalid build revision")
    if not field["guest"] or not candidate["revision"] or not field["route"]:
        errors.append("Missing guest, candidate or route")
    if type(candidate["field_verified"]) is not bool:
        errors.append("field_verified must be a boolean")
    if candidate["field_verified"] and (not field["host"] or
            not candidate.get("field_evidence") or
            not (DOCS / candidate["field_evidence"]).is_file()):
        errors.append("Field verification requires a known host and linked field evidence")
    paths = [ROOT / "AGENTS.md", ROOT / "PROJECT_MEMORY.md", DOCS / field["report"]]
    paths.extend(DOCS / (name + ".md") for name in (
        "ARCHITECTURE", "BENCHMARKS", "ROADMAP", "REGRESSIONS", "DECISIONS", "RELEASE_CHECKLIST"))
    for path in paths:
        if not path.is_file():
            errors.append(f"Missing {path.name}")
            continue
        text = path.read_text(encoding="utf-8")
        if path == paths[2] and (field["guest"] not in text or field["version"] not in text):
            errors.append("Field report does not match the recorded build")
        for ref in re.findall(r'\]\(([^)]+)\)', text):
            if "://" not in ref and not (path.parent / ref.split("#")[0]).exists():
                errors.append(f"Broken link in {path.name}: {ref}")
    ids = set()
    for item in state["issues"]:
        key = item["id"]
        if not key or key in ids or item["priority"] not in (0, 1, 2, 3):
            errors.append(f"Invalid or duplicate issue {key}")
        ids.add(key)
        if item["status"] not in ("open", "partial", "candidate", "verified"):
            errors.append(f"Unknown status for {key}")
        if not item["evidence"].strip() or not item["next"].strip():
            errors.append(f"Missing evidence or next step for {key}")
        if item["status"] == "verified" and (not item.get("verification") or
                not (DOCS / item["verification"]).is_file()):
            errors.append(f"Missing verification report for {key}")
    if not ids:
        errors.append("Retain issue history, including verified issues")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate memory files and links")
    args = parser.parse_args()
    state = json.loads(LEDGER.read_text(encoding="utf-8"))
    errors = validate(state)
    if errors:
        sys.exit("\n".join(errors))
    if args.check:
        print("Memory files and evidence references passed. Product tests are separate.")
        return
    field, candidate = state["field"], state["candidate"]
    head = git("rev-parse", "--short", "HEAD")
    ancestry = git("merge-base", "--is-ancestor", candidate["revision"], "HEAD")
    result = {0:"present", 1:"NOT in checkout history"}.get(
        ancestry.returncode if ancestry else None, "unknown (check clone depth or squash merge)")
    print("Checkout", head.stdout.strip() if head and not head.returncode else "unknown")
    print("Last field report", state["as_of"], field["version"], field["guest"],
          "host", field["host"] or "UNKNOWN", field["route"])
    print(f"PR #{candidate['pr']} revision {candidate['revision']} {result}")
    print("Field verified:", candidate["field_verified"], "| Check both running builds separately.")
    for item in sorted(state["issues"], key=lambda i: i["priority"]):
        if item["status"] != "verified":
            print(f"P{item['priority']} {item['id']} ({item['status']}) {item['next']}")
    print("Evidence:", (DOCS / field["report"]).relative_to(ROOT))


if __name__ == "__main__":
    main()
