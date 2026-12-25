import importlib.util
import tempfile
import unittest
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, NameObject, RectangleObject

TOOLS = Path(__file__).resolve().parents[1]


def load(name):
    spec = importlib.util.spec_from_file_location(name, TOOLS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


pdf = load("pdf_plan_to_svg")


def tiled_pdf(path, different=False, gap=False):
    writer = PdfWriter()
    stream = DecodedStreamObject()
    stream.set_data(b"0 0 100 100 re S\n")
    reference = writer._add_object(stream)
    for i, box in enumerate([(10, 20, 60, 120), (60, 20, 110, 120)]):
        page = writer.add_blank_page(100, 100)
        if gap and i == 1:
            box = (70, 20, 110, 120)
        page.mediabox = RectangleObject(box)
        page.cropbox = RectangleObject(box)
        page[NameObject("/Contents")] = reference
        if different and i == 1:
            other = DecodedStreamObject()
            other.set_data(b"0 0 50 50 re S\n")
            page[NameObject("/Contents")] = writer._add_object(other)
    with path.open("wb") as target:
        writer.write(target)


class SharedDrawingTests(unittest.TestCase):
    def test_restore_nonzero_canvas_and_single_copy(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "tiles.pdf"
            output = Path(tmp) / "merged.pdf"
            tiled_pdf(source)
            original = source.read_bytes()
            reader = PdfReader(source)
            report = pdf.inspect_tiles(reader)
            self.assertEqual(report["canvas"], (10, 20, 110, 120))
            pdf.restore_pdf(reader, report, output)
            restored = PdfReader(output)
            self.assertEqual(len(restored.pages), 1)
            self.assertEqual(list(restored.pages[0].cropbox), [10, 20, 110, 120])
            self.assertEqual(
                restored.pages[0].get_contents().get_data(), b"0 0 100 100 re S\n"
            )
            self.assertEqual(source.read_bytes(), original)

    def test_reject_different_drawings_gaps_overlap_and_rotation(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "tiles.pdf"
            for options in ({"different": True}, {"gap": True}):
                tiled_pdf(path, **options)
                with self.assertRaises(ValueError):
                    pdf.inspect_tiles(PdfReader(path))
            tiled_pdf(path)
            reader = PdfReader(path)
            reader.pages[1].cropbox = reader.pages[0].cropbox
            with self.assertRaisesRegex(ValueError, "overlap"):
                pdf.inspect_tiles(reader)
            reader = PdfReader(path)
            reader.pages[0].rotate(90)
            with self.assertRaisesRegex(ValueError, "rotated"):
                pdf.inspect_tiles(reader)


if __name__ == "__main__":
    unittest.main()
