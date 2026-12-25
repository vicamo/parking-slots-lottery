#!/usr/bin/env python3
"""Restore a shared PDF drawing from cropped tiles and export a vector SVG."""

import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import shutil
import subprocess
import tempfile

from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, RectangleObject


def fingerprint(page):
    """Compare drawing bytes and resource references without parsing CAD operators."""
    contents = page.get_contents()
    if contents is None:
        raise ValueError("A page has no drawing content")
    resources = io.BytesIO()
    page["/Resources"].write_to_stream(resources)
    return hashlib.sha256(contents.get_data() + resources.getvalue()).hexdigest()


def inspect_tiles(reader):
    if reader.is_encrypted:
        raise ValueError("Encrypted PDFs are not supported")
    if not reader.pages:
        raise ValueError("The PDF has no pages")
    signatures = []
    boxes = []
    for index, page in enumerate(reader.pages, 1):
        if page.rotation % 360 or page.get("/UserUnit", 1) != 1:
            raise ValueError(f"Page {index}: rotated/scaled pages are not supported")
        if page.get("/Annots"):
            raise ValueError(f"Page {index}: annotations must be flattened first")
        signatures.append(fingerprint(page))
        box = tuple(float(v) for v in page.cropbox)
        if (
            not all(math.isfinite(v) for v in box)
            or box[2] <= box[0]
            or box[3] <= box[1]
        ):
            raise ValueError(f"Page {index}: invalid crop box")
        boxes.append(box)
    if len(set(signatures)) != 1:
        raise ValueError(
            "Pages do not share identical drawing content and resources; no merge attempted"
        )
    bounds = (
        min(b[0] for b in boxes),
        min(b[1] for b in boxes),
        max(b[2] for b in boxes),
        max(b[3] for b in boxes),
    )
    for i, a in enumerate(boxes):
        for b in boxes[i + 1 :]:
            if (
                min(a[2], b[2]) - max(a[0], b[0]) > 1e-6
                and min(a[3], b[3]) - max(a[1], b[1]) > 1e-6
            ):
                raise ValueError("Crop boxes overlap; no merge attempted")
    covered = sum((b[2] - b[0]) * (b[3] - b[1]) for b in boxes)
    expected = (bounds[2] - bounds[0]) * (bounds[3] - bounds[1])
    if not math.isclose(covered, expected, rel_tol=1e-9, abs_tol=1e-6):
        raise ValueError(
            "Crop boxes leave gaps in the complete canvas; no merge attempted"
        )
    return {
        "mode": "shared-drawing",
        "pages": len(boxes),
        "crop_boxes": boxes,
        "canvas": bounds,
        "width": bounds[2] - bounds[0],
        "height": bounds[3] - bounds[1],
        "drawing_sha256": signatures[0],
    }


def restore_pdf(reader, report, destination):
    writer = PdfWriter()
    page = writer.add_page(reader.pages[0])
    for key in ("/MediaBox", "/CropBox", "/TrimBox", "/BleedBox", "/ArtBox"):
        page[NameObject(key)] = RectangleObject(report["canvas"])
    with Path(destination).open("wb") as stream:
        writer.write(stream)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument(
        "--output", type=Path, help="SVG output; required unless --inspect-only"
    )
    parser.add_argument("--report", type=Path, help="Optional JSON inspection report")
    parser.add_argument(
        "--merged-pdf", type=Path, help="Optional restored single-page PDF"
    )
    parser.add_argument("--inspect-only", action="store_true")
    parser.add_argument(
        "--force", action="store_true", help="Allow overwriting outputs"
    )
    args = parser.parse_args()
    if not args.inspect_only and not args.output:
        parser.error("--output is required unless --inspect-only is used")
    outputs = [p for p in (args.output, args.report, args.merged_pdf) if p]
    if len({p.resolve() for p in outputs}) != len(outputs):
        parser.error("Output paths must be distinct")
    for path in outputs:
        if path.resolve() == args.input.resolve() or (path.exists() and not args.force):
            parser.error(f"Refusing to overwrite {path}; use --force for output files")
    try:
        reader = PdfReader(args.input)
        report = inspect_tiles(reader)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        if not args.inspect_only:
            converter = shutil.which("pdftocairo")
            if not converter:
                raise ValueError("Install Poppler (pdftocairo) to export SVG")
            with tempfile.TemporaryDirectory(prefix="pdf-plan-") as tmp:
                pdf = Path(tmp) / "drawing.pdf"
                svg = Path(tmp) / "drawing.svg"
                restore_pdf(reader, report, pdf)
                subprocess.run([converter, "-svg", str(pdf), str(svg)], check=True)
                args.output.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(svg, args.output)
                if args.merged_pdf:
                    args.merged_pdf.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(pdf, args.merged_pdf)
        if args.report:
            args.report.parent.mkdir(parents=True, exist_ok=True)
            args.report.write_text(
                json.dumps(report, ensure_ascii=False, indent=2) + "\n"
            )
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Error: {error}\n")


if __name__ == "__main__":
    main()
