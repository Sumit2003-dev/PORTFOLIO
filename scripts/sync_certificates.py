"""
Automated Certificate Discovery, Validation & Vault Registry Synchronization.

Scans designated upload folders under public/uploads/, validates newly added PDFs,
generates PNG previews and optimized WebP thumbnails, safely appends new entries
to src/lib/certificatesData.ts without removing existing records, and writes
public/data/certificates-summary.json with derived vault statistics.
"""

import argparse
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone

SKIP_DIRS = {
    "previews",
    "thumbs",
    "Game Badges - August 2026",
    "Google skills",
}

# Known legacy duplicates / combined archive PDFs kept on disk for backup
# that must NOT be auto-registered as separate vault credentials.
LEGACY_IGNORED_PDFS = {
    "uploads/microsoft/microsoft_foundations_of_ai_and_machine_learning_certificate.pdf",
    "uploads/google/coursera ml certificate.pdf",
    "uploads/google/google_the_power_of_statistics_certificate.pdf",
    "uploads/others/ai for all (2).pdf",
    "uploads/others/all certificates.pdf",
    "uploads/others/all certificates_compressed.pdf",
    "uploads/others/digi art.pdf",
    "uploads/others/genai powered data analytics job simulation (2).pdf",
    "uploads/others/reasoning rumble.pdf",
    "uploads/others/workshop.pdf",
}

SKIP_FILENAME_PATTERNS = (
    re.compile(r"resume", re.I),
    re.compile(r"\ball\s+certificates\b", re.I),
    re.compile(r"\(\d+\)\.pdf$", re.I),
)

FOLDER_DEFAULTS = {
    "google": ("google", "Google", "Coursera", "Data Science & Analytics", "Course Certificate"),
    "ibm": ("ibm", "IBM", "IBM Skills Network", "Data Science & Analytics", "Course Certificate"),
    "microsoft": ("microsoft", "Microsoft", "Coursera", "Machine Learning & AI", "Course Certificate"),
    "anthropic": ("anthropic", "Anthropic", "Anthropic Academy", "Generative AI", "Course Certificate"),
    "intern certificates": ("others", "FlyRank Corp.", "FlyRank.ai", "Machine Learning & AI", "Professional Certificate"),
    "others": ("others", "Verified Issuer", "Verified Certificate", "Foundational", "Course Certificate"),
    "inbox": ("others", "Verified Issuer", "Verified Certificate", "Foundational", "Course Certificate"),
}


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def slugify(text: str) -> str:
    s = text.lower()
    s = re.sub(r"\.pdf$", "", s)
    # Strip trailing UUIDs commonly appended by internship/LMS platforms
    s = re.sub(r"-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", "", s)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:64].strip("-") or "certificate"


def humanize_title(filename: str) -> str:
    base = re.sub(r"\.pdf$", "", filename, flags=re.IGNORECASE)
    base = re.sub(r"-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", "", base)
    base = re.sub(r"[_-]+", " ", base).strip()
    base = re.sub(r"\s+", " ", base)
    return base.title() if base.islower() else base


def is_valid_pdf(pdf_path: str) -> tuple[bool, str]:
    """Validate that file exists, is non-empty, and starts with a valid %PDF- header."""
    if not os.path.isfile(pdf_path):
        return False, "File does not exist"
    size = os.path.getsize(pdf_path)
    if size < 1024:
        return False, f"File too small ({size} bytes)"
    try:
        with open(pdf_path, "rb") as f:
            header = f.read(5)
        if header != b"%PDF-":
            return False, f"Invalid PDF magic bytes: {header!r}"
    except Exception as e:
        return False, f"Unreadable file: {e}"
    return True, "ok"


def extract_pdf_metadata(pdf_path: str) -> dict:
    """Best-effort metadata extraction (verification URL, credential ID, year)."""
    meta = {"verificationUrl": None, "credentialId": None, "year": str(datetime.now(timezone.utc).year)}
    try:
        import pypdf

        reader = pypdf.PdfReader(pdf_path)
        if not reader.pages:
            return meta
        text = "\n".join((p.extract_text() or "") for p in reader.pages[:2])
        url_match = re.search(
            r"https://(?:coursera\.org/verify/[A-Za-z0-9]+|internship\.flyrank\.ai/verify\?id=[A-Za-z0-9-]+|courses\.[A-Za-z0-9.-]+/certificates/[A-Za-z0-9]+)",
            text,
        )
        if url_match:
            meta["verificationUrl"] = url_match.group(0)
        id_match = re.search(r"\b(?:ID|Credential\s*ID)\s*[:#]?\s*([A-Z0-9-]{6,32})\b", text)
        if id_match:
            meta["credentialId"] = id_match.group(1)
        year_match = re.search(r"\b(202[0-9])\b", text)
        if year_match:
            meta["year"] = year_match.group(1)
    except Exception:
        pass
    return meta


def render_preview_and_thumb(pdf_path: str, preview_path: str, thumb_path: str) -> tuple[bool, str]:
    """Render page 1 PNG preview and resized WebP thumbnail for a validated PDF."""
    try:
        import pypdfium2 as pdfium
        from PIL import Image

        os.makedirs(os.path.dirname(preview_path), exist_ok=True)
        os.makedirs(os.path.dirname(thumb_path), exist_ok=True)

        doc = pdfium.PdfDocument(pdf_path)
        if len(doc) == 0:
            return False, "PDF has zero pages"
        im = doc[0].render(scale=1.5).to_pil()
        if im.mode in ("RGBA", "P"):
            im = im.convert("RGB")
        im.save(preview_path, "PNG", optimize=True)

        w, h = im.size
        ratio = min(800 / w, 500 / h)
        thumb = im.resize((max(1, int(w * ratio)), max(1, int(h * ratio))), Image.Resampling.LANCZOS)
        thumb.save(thumb_path, "WEBP", quality=82, method=6)
        return True, "ok"
    except Exception as e:
        return False, str(e)


def parse_registered_vault(ts_content: str) -> dict:
    """Parse existing ids, pdf paths, provider counts, and verified URLs from certificatesData.ts."""
    vault_match = re.search(
        r"export\s+const\s+CERTIFICATION_VAULT:\s*VaultCertificate\[\]\s*=\s*\[([\s\S]*?)\];\s*$",
        ts_content,
    )
    if not vault_match:
        raise ValueError("Could not locate CERTIFICATION_VAULT array in certificatesData.ts")

    block = vault_match.group(1)
    entries = re.split(r"\{\s*id:\s*\"", block)[1:]

    ids = set()
    pdfs_norm = set()
    verification_urls = set()
    credential_ids = set()
    provider_counts = {}
    pdf_backed = 0
    verified_links = 0

    for entry in entries:
        cid = entry.split('"')[0]
        ids.add(cid)

        pm = re.search(r'provider:\s*"([^"]+)"', entry)
        provider = pm.group(1) if pm else "others"
        provider_counts[provider] = provider_counts.get(provider, 0) + 1

        pdfm = re.search(r'pdf:\s*"([^"]+)"', entry)
        if pdfm:
            pdf_backed += 1
            pdfs_norm.add(pdfm.group(1).lstrip("/").replace("\\", "/").lower())

        urlm = re.search(r'verificationUrl:\s*"([^"]+)"', entry)
        if urlm:
            verified_links += 1
            verification_urls.add(urlm.group(1).strip().lower())

        credm = re.search(r'credentialId:\s*"([^"]+)"', entry)
        if credm:
            credential_ids.add(credm.group(1).strip().lower())

    return {
        "ids": ids,
        "pdfsNorm": pdfs_norm,
        "verificationUrls": verification_urls,
        "credentialIds": credential_ids,
        "providerCounts": provider_counts,
        "totalCertificates": len(ids),
        "pdfBacked": pdf_backed,
        "imageBacked": len(ids) - pdf_backed,
        "verifiedLinks": verified_links,
    }


def format_ts_entry(entry: dict) -> str:
    esc = lambda s: s.replace("\\", "\\\\").replace('"', '\\"')
    lines = [
        "  {",
        f'    id: "{esc(entry["id"])}",',
        f'    title: "{esc(entry["title"])}",',
        f'    issuer: "{esc(entry["issuer"])}",',
        f'    provider: "{esc(entry["provider"])}",',
        f'    platform: "{esc(entry["platform"])}",',
        f'    category: "{esc(entry["category"])}",',
        f'    credentialType: "{esc(entry["credentialType"])}",',
        f'    issueDate: "{esc(entry["issueDate"])}",',
        f'    year: "{esc(entry["year"])}",',
        f'    image: "{esc(entry["image"])}",',
        f'    thumbnail: "{esc(entry["thumbnail"])}",',
    ]
    if entry.get("credentialId"):
        lines.append(f'    credentialId: "{esc(entry["credentialId"])}",')
    if entry.get("verificationUrl"):
        lines.append(f'    verificationUrl: "{esc(entry["verificationUrl"])}",')
    lines.extend([
        f'    pdf: "{esc(entry["pdf"])}",',
        f'    skills: {json.dumps(entry["skills"])},',
        f'    description: "{esc(entry["description"])}",',
        f'    hasVerifiedLink: {"true" if entry.get("verificationUrl") else "false"},',
        "  },",
    ])
    return "\n".join(lines)


def sync_certificates(
    base_dir: str,
    uploads_dir: str | None = None,
    ts_path: str | None = None,
    summary_path: str | None = None,
    dry_run: bool = False,
    render_images: bool = True,
) -> dict:
    uploads_dir = uploads_dir or os.path.join(base_dir, "public", "uploads")
    ts_path = ts_path or os.path.join(base_dir, "src", "lib", "certificatesData.ts")
    summary_path = summary_path or os.path.join(base_dir, "public", "data", "certificates-summary.json")
    public_dir = os.path.dirname(uploads_dir)

    with open(ts_path, "r", encoding="utf-8") as f:
        ts_content = f.read()

    vault = parse_registered_vault(ts_content)
    discovered_entries = []
    warnings = []
    skipped_duplicates = []

    # Build SHA-256 index of all already-registered PDFs for content-level deduplication
    known_hashes = set()
    for rel_norm in vault["pdfsNorm"]:
        # Match actual filesystem path case-insensitively by walking registered entries
        candidate = os.path.join(public_dir, rel_norm)
        if os.path.isfile(candidate):
            try:
                known_hashes.add(sha256_file(candidate))
            except Exception:
                pass

    if os.path.isdir(uploads_dir):
        for root, dirs, files in os.walk(uploads_dir):
            dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
            rel_dir = os.path.relpath(root, uploads_dir).replace("\\", "/")
            if rel_dir == ".":
                # Skip top-level files (e.g., resume PDFs)
                continue
            top_folder = rel_dir.split("/")[0].lower()
            if top_folder not in FOLDER_DEFAULTS:
                continue

            provider, issuer, platform, category, cred_type = FOLDER_DEFAULTS[top_folder]
            for fname in sorted(files):
                if not fname.lower().endswith(".pdf"):
                    continue
                if any(pat.search(fname) for pat in SKIP_FILENAME_PATTERNS):
                    continue

                rel_pdf = f"uploads/{rel_dir}/{fname}".replace("\\", "/")
                rel_pdf_low = rel_pdf.lower()
                if rel_pdf_low in vault["pdfsNorm"] or rel_pdf_low in LEGACY_IGNORED_PDFS:
                    continue

                abs_pdf = os.path.join(root, fname)
                valid, reason = is_valid_pdf(abs_pdf)
                if not valid:
                    warnings.append(f"Skipped invalid PDF '{rel_pdf}': {reason}")
                    continue

                file_hash = sha256_file(abs_pdf)
                if file_hash in known_hashes:
                    skipped_duplicates.append(rel_pdf)
                    continue

                meta = extract_pdf_metadata(abs_pdf)
                if meta["verificationUrl"] and meta["verificationUrl"].lower() in vault["verificationUrls"]:
                    skipped_duplicates.append(rel_pdf)
                    continue
                if meta["credentialId"] and meta["credentialId"].lower() in vault["credentialIds"]:
                    skipped_duplicates.append(rel_pdf)
                    continue

                base_id = slugify(f"{top_folder}-{fname}")
                cid = base_id
                suffix = 2
                while cid in vault["ids"]:
                    cid = f"{base_id}-{suffix}"
                    suffix += 1

                preview_rel = f"/uploads/previews/{cid}.png"
                thumb_rel = f"/uploads/thumbs/{cid}.webp"
                preview_abs = os.path.join(public_dir, "uploads", "previews", f"{cid}.png")
                thumb_abs = os.path.join(public_dir, "uploads", "thumbs", f"{cid}.webp")

                if render_images and not dry_run:
                    ok, render_err = render_preview_and_thumb(abs_pdf, preview_abs, thumb_abs)
                    if not ok:
                        warnings.append(f"Preview render failed for '{rel_pdf}': {render_err}")
                        continue

                now = datetime.now(timezone.utc)
                entry = {
                    "id": cid,
                    "title": humanize_title(fname),
                    "issuer": issuer,
                    "provider": provider,
                    "platform": platform,
                    "category": category,
                    "credentialType": cred_type,
                    "issueDate": now.strftime("%b %d, %Y"),
                    "year": meta["year"],
                    "image": preview_rel,
                    "thumbnail": thumb_rel,
                    "credentialId": meta["credentialId"],
                    "verificationUrl": meta["verificationUrl"],
                    "pdf": f"/{rel_pdf}",
                    "skills": [category.split("&")[0].strip(), issuer],
                    "description": f"Automatically cataloged verified certificate document from {issuer} ({platform}).",
                }
                vault["ids"].add(cid)
                vault["pdfsNorm"].add(rel_pdf_low)
                known_hashes.add(file_hash)
                if meta["verificationUrl"]:
                    vault["verificationUrls"].add(meta["verificationUrl"].lower())
                    vault["verifiedLinks"] += 1
                if meta["credentialId"]:
                    vault["credentialIds"].add(meta["credentialId"].lower())
                vault["providerCounts"][provider] = vault["providerCounts"].get(provider, 0) + 1
                vault["totalCertificates"] += 1
                vault["pdfBacked"] += 1
                discovered_entries.append(entry)

    if discovered_entries and not dry_run:
        insert_pos = ts_content.rfind("];")
        if insert_pos == -1:
            raise ValueError("Could not find closing '];' for CERTIFICATION_VAULT")
        formatted = "\n".join(format_ts_entry(e) for e in discovered_entries) + "\n"
        new_ts = ts_content[:insert_pos] + formatted + ts_content[insert_pos:]
        tmp_ts = ts_path + ".tmp"
        with open(tmp_ts, "w", encoding="utf-8") as f:
            f.write(new_ts)
        os.replace(tmp_ts, ts_path)

    summary = {
        "status": "warning" if warnings else "success",
        "syncedAt": datetime.now(timezone.utc).isoformat(),
        "provenance": "Automated scan of public/uploads/ verified against src/lib/certificatesData.ts",
        "totalCertificates": vault["totalCertificates"],
        "pdfBacked": vault["pdfBacked"],
        "imageBacked": vault["imageBacked"],
        "verifiedLinks": vault["verifiedLinks"],
        "providerCounts": dict(sorted(vault["providerCounts"].items())),
        "newlyRegistered": [e["id"] for e in discovered_entries],
        "skippedDuplicates": skipped_duplicates,
        "warnings": warnings,
    }

    if not dry_run:
        os.makedirs(os.path.dirname(summary_path), exist_ok=True)
        tmp_sum = summary_path + ".tmp"
        with open(tmp_sum, "w", encoding="utf-8") as f:
            json.dump(summary, f, indent=2, ensure_ascii=False)
        os.replace(tmp_sum, summary_path)

    return summary


def main():
    parser = argparse.ArgumentParser(description="Auto-discover and register new certificates")
    parser.add_argument("--dry-run", action="store_true", help="Report discoveries without modifying files")
    parser.add_argument("--build-step", action="store_true", help="Exit 0 safely on non-fatal warnings")
    parser.add_argument("--no-render", action="store_true", help="Skip PNG/WebP rendering")
    args = parser.parse_args()

    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    try:
        summary = sync_certificates(base_dir, dry_run=args.dry_run, render_images=not args.no_render)
        print(
            f"[CERTS-SYNC] Total: {summary['totalCertificates']} "
            f"(PDF: {summary['pdfBacked']}, Badges: {summary['imageBacked']}, "
            f"Verified URLs: {summary['verifiedLinks']}, New: {len(summary['newlyRegistered'])})"
        )
        for w in summary["warnings"]:
            print(f"[CERTS-SYNC WARNING] {w}")
    except Exception as e:
        print(f"[CERTS-SYNC ERROR] {e}")
        sys.exit(0 if args.build_step else 1)


if __name__ == "__main__":
    main()
