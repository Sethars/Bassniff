"""Download the public attachments on IFRA's Standards Documentation page."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import file_digest
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
from urllib.parse import unquote, urljoin, urlsplit
from zipfile import is_zipfile

PAGE = ("https://ifrafragrance.org/initiatives-positions/safe-use-fragrance-science/"
        "ifra-standards/ifra-standards-documentation")
VERIFIED_STANDARDS = {
    name: "https://d3t14p1xronwr0.cloudfront.net/docs/standards/" + name
    for name in ("IFRA_STD_087.pdf", "IFRA_STD_186.pdf")
}
OUTPUT = Path(__file__).resolve().parents[1] / "data" / "ifra" / "reference"


class Attachments(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = {}

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        link = urljoin(PAGE, dict(attrs).get("href", ""))
        parsed = urlsplit(link)
        name = Path(unquote(parsed.path)).name
        if (parsed.scheme == "https" and parsed.hostname in {
            "ifrafragrance.org", "d3t14p1xronwr0.cloudfront.net"
        } and Path(name).suffix.lower() in {".pdf", ".zip", ".xls", ".xlsx", ".doc", ".docx"}):
            if name in self.links and self.links[name] != link:
                raise RuntimeError(f"Dua sumber punya nama yang sama: {name}")
            self.links[name] = link


def curl(url, *args):
    return subprocess.run(
        ["curl", "-fsSL", "--retry", "2", "--max-time", "90", *args, url],
        check=True, capture_output=True,
    ).stdout


def download(item):
    name, url = item
    path = OUTPUT / name
    temp = path.with_suffix(path.suffix + ".part")
    try:
        curl(url, "-o", str(temp))
        with temp.open("rb") as file:
            header = file.read(8)
        suffix = path.suffix.lower()
        valid = (is_zipfile(temp) if suffix in {".zip", ".xlsx", ".docx"} else
                 header.startswith(b"%PDF-") if suffix == ".pdf" else
                 header == bytes.fromhex("d0cf11e0a1b11ae1"))
        if not valid:
            raise RuntimeError("Format berkas tidak cocok")
        temp.replace(path)
        with path.open("rb") as file:
            checksum = file_digest(file, "sha256").hexdigest()
        return {"file": name, "source": url, "bytes": path.stat().st_size, "sha256": checksum}
    except (OSError, RuntimeError, subprocess.CalledProcessError) as exc:
        temp.unlink(missing_ok=True)
        error = exc.stderr.decode().strip() if isinstance(exc, subprocess.CalledProcessError) else str(exc)
        return {"file": name, "source": url, "error": error}


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    parser = Attachments()
    parser.feed(curl(PAGE).decode())
    if not parser.links:
        raise SystemExit("Tidak ada dokumen ditemukan pada halaman IFRA.")
    with ThreadPoolExecutor(max_workers=6) as pool:
        entries = list(pool.map(download, parser.links.items()))
        standards = list(pool.map(download, VERIFIED_STANDARDS.items()))
    manifest = {
        "index": PAGE,
        "retrievedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "use": "Arsip referensi lokal. Versi aktif skrining diimpor terpisah.",
        "files": entries,
        "individualStandards": standards,
    }
    (OUTPUT / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    saved = entries + standards
    failures = [entry for entry in saved if "error" in entry]
    print(f"{len(saved) - len(failures)}/{len(saved)} dokumen terverifikasi format dan disimpan.")
    for item in failures:
        print(f"{item['file']}: {item['error']}")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
