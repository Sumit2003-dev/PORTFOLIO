"""
Centralized Synchronization Status & Derived Portfolio Statistics Generator.

Aggregates public/data/github-activity.json, leetcode-activity.json,
skills-snapshot.json, and certificates-summary.json into a single
public/data/sync-status.json manifest with freshness checks, provenance,
private-dashboard separation, and failure warnings.

Optionally updates centralized fallback numbers inside src/lib/data.ts
safely without ever overwriting valid values with null, zero, or empty data.
"""

import argparse
import json
import os
import re
from datetime import datetime, timezone

STALE_AFTER_HOURS = 36
AGING_AFTER_HOURS = 18


def load_json_safe(path: str) -> dict | None:
    if not os.path.exists(path):
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def compute_freshness(synced_at: str | None, now: datetime) -> tuple[str, float | None]:
    if not synced_at or not isinstance(synced_at, str):
        return ("unknown", None)
    try:
        iso = synced_at.replace("Z", "+00:00")
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        age_hours = max(0.0, (now - dt).total_seconds() / 3600.0)
        if age_hours >= STALE_AFTER_HOURS:
            return ("stale", round(age_hours, 1))
        if age_hours >= AGING_AFTER_HOURS:
            return ("aging", round(age_hours, 1))
        return ("fresh", round(age_hours, 1))
    except Exception:
        return ("unknown", None)


def count_data_ts_projects(data_ts_content: str) -> int | None:
    m = re.search(r"export\s+const\s+projects\s*=\s*\[([\s\S]*?)\];", data_ts_content)
    if not m:
        return None
    ids = re.findall(r'\bid:\s*"([^"]+)"', m.group(1))
    return len(ids) if ids else None


def build_sync_status(public_data_dir: str, data_ts_path: str | None = None, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)

    gh = load_json_safe(os.path.join(public_data_dir, "github-activity.json"))
    lc = load_json_safe(os.path.join(public_data_dir, "leetcode-activity.json"))
    sk = load_json_safe(os.path.join(public_data_dir, "skills-snapshot.json"))
    cs = load_json_safe(os.path.join(public_data_dir, "certificates-summary.json"))

    def make_source(key: str, label: str, raw: dict | None, metrics: dict, provenance: str, private_note: str | None = None):
        if raw is None:
            return {
                "id": key,
                "label": label,
                "status": "error",
                "freshness": "unknown",
                "syncedAt": None,
                "ageHours": None,
                "provenance": provenance,
                "warning": "Snapshot file missing or unreadable.",
                "privateDashboardNote": private_note,
                "metrics": metrics,
            }
        raw_status = str(raw.get("status") or "unknown").lower()
        synced_at = raw.get("syncedAt")
        freshness, age_hours = compute_freshness(synced_at, now)
        warnings = []
        if raw_status == "cached":
            warnings.append("Using cached fallback snapshot from last successful sync.")
        elif raw_status in ("error", "failed"):
            warnings.append("Last synchronization attempt failed; retained previous data.")
        elif raw_status == "warning":
            for w in raw.get("warnings") or []:
                warnings.append(str(w))
        if freshness == "stale":
            warnings.append(f"Snapshot is stale ({age_hours}h old; threshold {STALE_AFTER_HOURS}h).")

        effective_status = (
            "error" if raw_status in ("error", "failed")
            else "cached" if raw_status == "cached"
            else "warning" if warnings
            else "synced"
        )
        return {
            "id": key,
            "label": label,
            "status": effective_status,
            "freshness": freshness,
            "syncedAt": synced_at,
            "ageHours": age_hours,
            "provenance": provenance,
            "warning": " ".join(warnings) if warnings else None,
            "privateDashboardNote": private_note,
            "metrics": metrics,
        }

    gh_repos = (gh or {}).get("profile", {}).get("publicRepos")
    gh_contribs = (gh or {}).get("contributions", {}).get("total")
    gh_source = make_source(
        "github",
        "GitHub Activity",
        gh,
        {
            "publicRepos": gh_repos,
            "contributions": gh_contribs,
            "followers": (gh or {}).get("profile", {}).get("followers"),
        },
        (gh or {}).get("profile", {}).get("provenance") or "Official GitHub REST API v3 & contribution transcript",
    )

    lc_priv = (lc or {}).get("privateDashboard") or {}
    lc_source = make_source(
        "leetcode",
        "LeetCode Activity",
        lc,
        {
            "totalSolved": (lc or {}).get("totalSolved"),
            "easySolved": (lc or {}).get("easySolved"),
            "mediumSolved": (lc or {}).get("mediumSolved"),
            "hardSolved": (lc or {}).get("hardSolved"),
            "ranking": (lc or {}).get("ranking"),
            "submissionsTotal": (lc or {}).get("submissionsTotal"),
            "contestRatingPublic": (lc or {}).get("contestRating"),
            "contestRatingPrivate": lc_priv.get("contestRating"),
        },
        (lc or {}).get("provenance") or "Official LeetCode GraphQL public profile endpoint",
        private_note=(
            f"Contest rating {lc_priv.get('contestRating')} ({lc_priv.get('contestsAttended')} contests attended) "
            f"verified from private dashboard ({lc_priv.get('lastManualVerification')}); hidden publicly until 6 contests."
            if lc_priv.get("contestRating") is not None
            else None
        ),
    )

    sk_prof = (sk or {}).get("profile") or {}
    sk_priv = sk_prof.get("privateDashboard") or {}
    sk_prog = sk_priv.get("progress") or {}
    sk_source = make_source(
        "googleSkills",
        "Google Skills & Cloud",
        sk,
        {
            "totalBadges": sk_prof.get("totalBadges"),
            "points": sk_prof.get("points"),
            "league": sk_prof.get("league"),
            "leaguePosition": sk_priv.get("leaguePosition"),
            "streakDays": sk_priv.get("streakDays"),
            "lessons": sk_prog.get("lessons"),
            "labs": sk_prog.get("labs"),
            "checks": sk_prog.get("checks"),
            "courses": sk_prog.get("courses"),
            "games": sk_prog.get("games"),
            "paths": sk_prog.get("paths"),
        },
        sk_prof.get("provenance") or "Google Cloud Skills Boost public profile HTML sync",
        private_note=(
            f"Streak ({sk_priv.get('streakDays')}d) & league rank (#{sk_priv.get('leaguePosition')}) verified "
            f"{sk_priv.get('lastManualVerification')}; learning progress verified {sk_priv.get('progressLastVerified', 'private session')}."
            if sk_priv
            else None
        ),
    )

    cs_source = make_source(
        "certificates",
        "Certificate Vault",
        cs,
        {
            "totalCertificates": (cs or {}).get("totalCertificates"),
            "pdfBacked": (cs or {}).get("pdfBacked"),
            "imageBacked": (cs or {}).get("imageBacked"),
            "verifiedLinks": (cs or {}).get("verifiedLinks"),
        },
        (cs or {}).get("provenance") or "Automated scan of public/uploads/ verified against certificatesData.ts",
    )

    sources = [gh_source, lc_source, sk_source, cs_source]
    statuses = [s["status"] for s in sources]
    if all(st == "synced" for st in statuses):
        overall = "healthy"
    elif any(st == "error" for st in statuses):
        overall = "degraded"
    else:
        overall = "warning"

    synced_timestamps = [s["syncedAt"] for s in sources if s["syncedAt"] and s["status"] in ("synced", "warning")]
    last_successful_sync = max(synced_timestamps) if synced_timestamps else None

    projects_count = None
    if data_ts_path and os.path.exists(data_ts_path):
        try:
            with open(data_ts_path, "r", encoding="utf-8") as f:
                projects_count = count_data_ts_projects(f.read())
        except Exception:
            projects_count = None

    return {
        "generatedAt": now.isoformat(),
        "lastSuccessfulSync": last_successful_sync,
        "overallStatus": overall,
        "staleThresholdHours": STALE_AFTER_HOURS,
        "schedule": "Daily at 03:00 UTC (GitHub Actions)",
        "derivedStats": {
            "totalCertificates": (cs or {}).get("totalCertificates"),
            "cloudBadges": sk_prof.get("totalBadges"),
            "arcadePoints": sk_prof.get("points"),
            "leaguePosition": sk_priv.get("leaguePosition"),
            "leetcodeSolved": (lc or {}).get("totalSolved"),
            "leetcodeEasy": (lc or {}).get("easySolved"),
            "leetcodeMedium": (lc or {}).get("mediumSolved"),
            "leetcodeHard": (lc or {}).get("hardSolved"),
            "leetcodeContestRatingPublic": (lc or {}).get("contestRating"),
            "leetcodeContestRatingPrivate": lc_priv.get("contestRating"),
            "githubRepos": gh_repos,
            "githubContributions": gh_contribs,
            "projectsCount": projects_count,
        },
        "sources": sources,
    }


def _safe_replace_positive(block: str, label: str, value) -> str:
    """Only replace numeric counter when value is a valid positive int."""
    if not isinstance(value, int) or isinstance(value, bool) or value <= 0:
        return block
    pattern = rf'(\{{\s*label:\s*"{re.escape(label)}",\s*value:\s*)\d+'
    return re.sub(pattern, rf"\g<1>{value}", block)


def update_data_ts_counters(data_ts_path: str, status_manifest: dict) -> bool:
    """Safely update centralized fallback counters in src/lib/data.ts without touching unrelated code."""
    if not os.path.exists(data_ts_path):
        return False
    with open(data_ts_path, "r", encoding="utf-8") as f:
        content = f.read()

    ds = status_manifest.get("derivedStats") or {}
    updated = content

    # Update stats array safely
    updated = _safe_replace_positive(updated, "Certificates", ds.get("totalCertificates"))
    updated = _safe_replace_positive(updated, "Cloud Badges", ds.get("cloudBadges"))
    updated = _safe_replace_positive(updated, "Cloud Skill Badges", ds.get("cloudBadges"))
    updated = _safe_replace_positive(updated, "Arcade Points", ds.get("arcadePoints"))
    updated = _safe_replace_positive(updated, "Problems Solved", ds.get("leetcodeSolved"))
    med = ds.get("leetcodeMedium")
    hard = ds.get("leetcodeHard")
    if isinstance(med, int) and isinstance(hard, int) and med >= 0 and hard >= 0:
        updated = _safe_replace_positive(updated, "Medium / Hard", med + hard)
        updated = _safe_replace_positive(updated, "Hard Solved", hard)
    updated = _safe_replace_positive(updated, "Public Repos", ds.get("githubRepos"))
    updated = _safe_replace_positive(updated, "Contributions", ds.get("githubContributions"))

    if updated == content:
        return False
    tmp = data_ts_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(updated)
    os.replace(tmp, data_ts_path)
    return True


def main():
    parser = argparse.ArgumentParser(description="Generate centralized sync-status.json manifest")
    parser.add_argument("--public-dir", help="Custom public/data directory")
    parser.add_argument("--update-data-ts", action="store_true", help="Safely update derived counters in src/lib/data.ts")
    args = parser.parse_args()

    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    public_data_dir = args.public_dir or os.path.join(base_dir, "public", "data")
    data_ts_path = os.path.join(base_dir, "src", "lib", "data.ts")
    out_path = os.path.join(public_data_dir, "sync-status.json")

    os.makedirs(public_data_dir, exist_ok=True)
    manifest = build_sync_status(public_data_dir, data_ts_path=data_ts_path)

    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    os.replace(tmp, out_path)

    print(f"[SYNC-STATUS] Overall: {manifest['overallStatus']} | Saved -> {out_path}")
    for s in manifest["sources"]:
        warn = f" | WARNING: {s['warning']}" if s["warning"] else ""
        print(f"  - {s['id']}: {s['status']} ({s['freshness']}){warn}")

    if args.update_data_ts:
        changed = update_data_ts_counters(data_ts_path, manifest)
        print(f"[SYNC-STATUS] src/lib/data.ts counters updated: {changed}")


if __name__ == "__main__":
    main()
