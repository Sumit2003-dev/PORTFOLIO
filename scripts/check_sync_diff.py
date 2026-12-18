"""
Meaningful Snapshot Diff Detector.

Prevents unnecessary auto-sync commits when only volatile timestamps
(syncedAt, generatedAt, ageHours) changed between runs.
Exits 0 if meaningful changes exist (or if non-JSON files changed),
exits 1 if no meaningful changes exist.
"""

import json
import subprocess
import sys

VOLATILE_KEYS = {"syncedAt", "generatedAt", "ageHours"}
DATA_FILES = {
    "public/data/github-activity.json",
    "public/data/leetcode-activity.json",
    "public/data/developer-activity.json",
    "public/data/skills-snapshot.json",
    "public/data/certificates-summary.json",
    "public/data/sync-status.json",
}


def strip_volatile(obj):
    if isinstance(obj, dict):
        return {k: strip_volatile(v) for k, v in obj.items() if k not in VOLATILE_KEYS}
    if isinstance(obj, list):
        return [strip_volatile(x) for x in obj]
    return obj


def is_meaningful_json_change(old_raw: str, new_raw: str) -> bool:
    try:
        old_data = strip_volatile(json.loads(old_raw))
        new_data = strip_volatile(json.loads(new_raw))
        return old_data != new_data
    except Exception:
        return old_raw != new_raw


def detect_changes(paths: list[str] | None = None) -> list[str]:
    cmd = ["git", "status", "--porcelain"]
    if paths:
        cmd.extend(["--", *paths])
    out = subprocess.check_output(cmd, text=True)
    changed = []
    for line in out.splitlines():
        if not line.strip():
            continue
        rel = line[3:].strip().strip('"')
        if rel not in DATA_FILES:
            changed.append(rel)
            continue
        try:
            old_raw = subprocess.check_output(["git", "show", f"HEAD:{rel}"], text=True, stderr=subprocess.DEVNULL)
        except subprocess.CalledProcessError:
            # Newly created file is meaningful
            changed.append(rel)
            continue
        try:
            with open(rel, "r", encoding="utf-8") as f:
                new_raw = f.read()
        except Exception:
            changed.append(rel)
            continue
        if is_meaningful_json_change(old_raw, new_raw):
            changed.append(rel)
    return changed


def main():
    paths = sys.argv[1:] or None
    changed = detect_changes(paths)
    if changed:
        print("MEANINGFUL_CHANGES=" + ",".join(changed))
        sys.exit(0)
    print("NO_MEANINGFUL_CHANGES")
    sys.exit(1)


if __name__ == "__main__":
    main()
