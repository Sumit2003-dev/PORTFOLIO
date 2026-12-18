"""
Unit & Regression Tests for Fully Automated Portfolio Synchronization.

Covers:
1. Automated certificate discovery, PDF header validation, duplicate skipping,
   registry append safety, and summary generation.
2. Centralized sync-status manifest generation, freshness thresholds, stale/cached
   warnings, and privateDashboard separation.
3. Safe data.ts counter updates (never overwrites valid numbers with null/0/bool).
4. Meaningful diff detection ignoring volatile timestamps.
"""

import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sync_certificates import is_valid_pdf, sync_certificates
from generate_sync_status import build_sync_status, compute_freshness, update_data_ts_counters
from check_sync_diff import is_meaningful_json_change


MINIMAL_TS = '''export const CERTIFICATION_VAULT: VaultCertificate[] = [
  {
    id: "existing-cert",
    title: "Existing Cert",
    issuer: "Google",
    provider: "google",
    platform: "Coursera",
    category: "Data Science & Analytics",
    credentialType: "Course Certificate",
    issueDate: "Jan 1, 2026",
    year: "2026",
    image: "/uploads/previews/existing-cert.png",
    thumbnail: "/uploads/thumbs/existing-cert.webp",
    pdf: "/uploads/google/existing.pdf",
    skills: ["Python"],
    description: "Existing.",
    hasVerifiedLink: false,
  },
];
'''


class TestCertificateAutoSync(unittest.TestCase):
    def _make_fake_pdf(self, path: str, marker: bytes = b"unique-content"):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        # Valid %PDF- header padded over 1024 bytes for size check
        content = b"%PDF-1.4\n%" + marker + b"\n" + (b" " * 1200) + b"\n%%EOF\n"
        with open(path, "wb") as f:
            f.write(content)

    def test_validates_pdf_header_and_size(self):
        with tempfile.TemporaryDirectory() as tmp:
            good = os.path.join(tmp, "good.pdf")
            bad = os.path.join(tmp, "bad.pdf")
            tiny = os.path.join(tmp, "tiny.pdf")
            self._make_fake_pdf(good)
            with open(bad, "wb") as f:
                f.write(b"not a pdf" * 200)
            with open(tiny, "wb") as f:
                f.write(b"%PDF-1.4")

            self.assertTrue(is_valid_pdf(good)[0])
            self.assertFalse(is_valid_pdf(bad)[0])
            self.assertFalse(is_valid_pdf(tiny)[0])

    def test_discovers_new_pdf_and_skips_duplicates_and_resumes(self):
        with tempfile.TemporaryDirectory() as tmp:
            uploads = os.path.join(tmp, "public", "uploads")
            ts_path = os.path.join(tmp, "src", "lib", "certificatesData.ts")
            sum_path = os.path.join(tmp, "public", "data", "certificates-summary.json")
            os.makedirs(os.path.dirname(ts_path), exist_ok=True)
            with open(ts_path, "w", encoding="utf-8") as f:
                f.write(MINIMAL_TS)

            # Existing PDF + exact content duplicate under another filename + resume + corrupt + brand new
            self._make_fake_pdf(os.path.join(uploads, "google", "existing.pdf"), b"existing")
            self._make_fake_pdf(os.path.join(uploads, "google", "existing-copy.pdf"), b"existing")
            self._make_fake_pdf(os.path.join(uploads, "others", "My_Resume_2026.pdf"), b"resume")
            with open(os.path.join(uploads, "others", "corrupt.pdf"), "wb") as f:
                f.write(b"broken" * 300)
            self._make_fake_pdf(os.path.join(uploads, "google", "brand_new_cert.pdf"), b"brand-new")

            summary = sync_certificates(
                tmp,
                uploads_dir=uploads,
                ts_path=ts_path,
                summary_path=sum_path,
                render_images=False,
            )

            self.assertEqual(summary["totalCertificates"], 2)
            self.assertEqual(len(summary["newlyRegistered"]), 1)
            self.assertIn("existing-copy.pdf", " ".join(summary["skippedDuplicates"]))
            self.assertEqual(len(summary["warnings"]), 1)

            with open(ts_path, "r", encoding="utf-8") as f:
                updated_ts = f.read()
            self.assertIn("existing-cert", updated_ts)
            self.assertIn("google-brand-new-cert", updated_ts)
            self.assertNotIn("existing-copy", updated_ts)
            self.assertNotIn("Resume", updated_ts)


class TestSyncStatusManifest(unittest.TestCase):
    def test_freshness_classification(self):
        now = datetime(2026, 12, 18, 12, 0, 0, tzinfo=timezone.utc)
        self.assertEqual(compute_freshness((now - timedelta(hours=2)).isoformat(), now)[0], "fresh")
        self.assertEqual(compute_freshness((now - timedelta(hours=24)).isoformat(), now)[0], "aging")
        self.assertEqual(compute_freshness((now - timedelta(hours=48)).isoformat(), now)[0], "stale")
        self.assertEqual(compute_freshness("not-a-date", now)[0], "unknown")

    def test_status_manifest_surfaces_cached_and_stale_warnings(self):
        now = datetime(2026, 12, 18, 12, 0, 0, tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as tmp:
            with open(os.path.join(tmp, "github-activity.json"), "w", encoding="utf-8") as f:
                json.dump({
                    "status": "success",
                    "syncedAt": (now - timedelta(hours=1)).isoformat(),
                    "profile": {"publicRepos": 14, "followers": 1},
                    "contributions": {"total": 120},
                }, f)
            with open(os.path.join(tmp, "leetcode-activity.json"), "w", encoding="utf-8") as f:
                json.dump({
                    "status": "cached",
                    "syncedAt": (now - timedelta(hours=48)).isoformat(),
                    "totalSolved": 405,
                    "easySolved": 109,
                    "mediumSolved": 218,
                    "hardSolved": 78,
                    "contestRating": None,
                    "privateDashboard": {"contestRating": 1460, "contestsAttended": 2},
                }, f)
            with open(os.path.join(tmp, "skills-snapshot.json"), "w", encoding="utf-8") as f:
                json.dump({
                    "status": "success",
                    "syncedAt": (now - timedelta(hours=2)).isoformat(),
                    "profile": {"totalBadges": 197, "points": 53995, "league": "Diamond League"},
                }, f)
            with open(os.path.join(tmp, "certificates-summary.json"), "w", encoding="utf-8") as f:
                json.dump({
                    "status": "success",
                    "syncedAt": (now - timedelta(hours=1)).isoformat(),
                    "totalCertificates": 56,
                    "pdfBacked": 52,
                    "imageBacked": 4,
                    "verifiedLinks": 20,
                }, f)

            manifest = build_sync_status(tmp, now=now)
            self.assertEqual(manifest["overallStatus"], "warning")
            lc = next(s for s in manifest["sources"] if s["id"] == "leetcode")
            self.assertEqual(lc["status"], "cached")
            self.assertEqual(lc["freshness"], "stale")
            self.assertIn("cached fallback", lc["warning"].lower())
            self.assertIn("stale", lc["warning"].lower())
            self.assertIsNone(manifest["derivedStats"]["leetcodeContestRatingPublic"])
            self.assertEqual(manifest["derivedStats"]["leetcodeContestRatingPrivate"], 1460)

    def test_safe_data_ts_counter_update_ignores_invalid_values(self):
        sample = '''export const stats = [
  { label: "Certificates", value: 56, suffix: "+" },
  { label: "Cloud Badges", value: 198, suffix: "+" },
];
'''
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "data.ts")
            with open(p, "w", encoding="utf-8") as f:
                f.write(sample)

            # Should NOT overwrite with None, 0, or bool
            changed = update_data_ts_counters(p, {
                "derivedStats": {"totalCertificates": 0, "cloudBadges": None}
            })
            self.assertFalse(changed)

            # Should update valid positive ints
            changed = update_data_ts_counters(p, {
                "derivedStats": {"totalCertificates": 60, "cloudBadges": 205}
            })
            self.assertTrue(changed)
            with open(p, "r", encoding="utf-8") as f:
                after = f.read()
            self.assertIn('value: 60', after)
            self.assertIn('value: 205', after)


class TestMeaningfulDiffDetection(unittest.TestCase):
    def test_ignores_volatile_timestamps(self):
        old = json.dumps({"syncedAt": "2026-12-17T00:00:00Z", "totalSolved": 405, "ageHours": 1.2})
        new = json.dumps({"syncedAt": "2026-12-18T00:00:00Z", "totalSolved": 405, "ageHours": 0.1})
        self.assertFalse(is_meaningful_json_change(old, new))

    def test_detects_real_metric_changes(self):
        old = json.dumps({"syncedAt": "2026-12-17T00:00:00Z", "totalSolved": 405})
        new = json.dumps({"syncedAt": "2026-12-18T00:00:00Z", "totalSolved": 406})
        self.assertTrue(is_meaningful_json_change(old, new))


if __name__ == "__main__":
    unittest.main()
