# Local drawing tools

These commands run locally and never upload the input documents. They are independent of the browser application. Generated drawings and annotation files are not committed.

## Requirements

Use Python 3.11 or later. Install `pypdf` in a virtual environment and Poppler (`pdftocairo`) using your operating system's package manager:

```sh
python3 -m venv .venv
.venv/bin/pip install -r tools/requirements.txt
# Debian/Ubuntu: sudo apt install poppler-utils
```

## Recover a shared PDF drawing

```sh
.venv/bin/python tools/pdf_plan_to_svg.py \
  example.pdf --inspect-only

.venv/bin/python tools/pdf_plan_to_svg.py \
  example.pdf \
  --output output/pdf/B1-plan.svg \
  --merged-pdf output/pdf/B1-plan.pdf \
  --report output/pdf/B1-plan.report.json
```

The tool compares content bytes and resources without parsing CAD drawing operators. Crop boxes must tile a rectangle without overlaps or gaps. It restores the bounding canvas from one shared drawing, rather than drawing all eight copies on top of each other. Page order does not matter. Different drawings, rotations, user-unit scaling, annotations, and encrypted input are rejected; this is not a general scanned-image stitcher. SVG output preserves source vectors; source raster images remain raster images. Poppler may outline text into paths. The source file is never overwritten. Existing outputs require `--force`.

## Tests

```sh
python3 -m unittest discover -s tools/tests -v
```
