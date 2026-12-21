"""Rank example bays by walking distance along the wang-shaped aisles.

SVG coordinates use 60 units per standard bay. Distances in the same
60-unit band share a preference; bands are compressed into ranks from zero.
Special bays then receive the configured example attribute offsets.
"""

import json
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
NS = {"svg": "http://www.w3.org/2000/svg"}
AISLES = (197.5, 467.5, 737.5)
SPINE_X = 420
ELEVATOR_X = 98
ELEVATOR_Y = AISLES[1]
BAND_WIDTH = 60
ATTRIBUTE_OFFSETS = {"重機": 100, "充電": 200, "無障礙": 300}


def walking_distance(x, aisle_y, spine_x=SPINE_X):
    """Follow an aisle to the spine before changing horizontal aisles."""
    if aisle_y == ELEVATOR_Y:
        return abs(x - ELEVATOR_X)
    return abs(ELEVATOR_X - spine_x) + abs(aisle_y - ELEVATOR_Y) + abs(x - spine_x)


def main():
    path = ROOT / "examples/parking.json"
    config = json.loads(path.read_text())
    for area in config["areas"]:
        root = ET.parse(ROOT / f"examples/{area['id']}.svg").getroot()
        spine_x = float(root.get("viewBox").split()[2]) / 2
        bands = {}
        for group in root.findall("svg:g", NS):
            slot_id = group.get("data-slot-id")
            if slot_id is None:
                continue
            rect = group.find("svg:rect", NS)
            x = float(rect.get("x")) + float(rect.get("width")) / 2
            y = float(rect.get("y")) + float(rect.get("height")) / 2
            aisle = min(AISLES, key=lambda value: abs(y - value))
            # All bays have the same short approach to their facing aisle.
            bands[slot_id] = int(walking_distance(x, aisle, spine_x) // BAND_WIDTH)
        ranks = {band: rank for rank, band in enumerate(sorted(set(bands.values())))}
        for slot in area["slots"]:
            slot["preference"] = ranks[bands[slot["id"]]] + sum(
                ATTRIBUTE_OFFSETS.get(attribute, 0) for attribute in slot["attributes"]
            )
        by_id = {slot["id"]: slot for slot in area["slots"]}
        prefix = area["id"] + "-"
        if area["id"] == "B1":
            assert by_id[prefix + "D03"]["preference"] == by_id[prefix + "F01"]["preference"]
    path.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
