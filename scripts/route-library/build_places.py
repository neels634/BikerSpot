"""Merge prototype destinations with geocoded CSV places into one id-keyed list (places.json)."""
import json, re, sys

geo = json.load(open(sys.argv[1]))
dest_ts = open(sys.argv[2]).read()
OUT = sys.argv[3]

# existing prototype destinations: id, name, lat, lon (approximate, 2-dp)
existing = {}
for m in re.finditer(r"\{ id: '([a-z0-9-]+)', name: '([^']+)', region: '([^']+)', district: '([^']+)', lat: ([\d.]+), lon: ([\d.]+), category: '([^']+)'", dest_ts):
    existing[m.group(1)] = dict(id=m.group(1), name=m.group(2), region=m.group(3), district=m.group(4),
                                lat=float(m.group(5)), lon=float(m.group(6)), category=m.group(7))
assert len(existing) == 27, len(existing)

# CSV names that are the same place as an existing prototype destination
SAME = {"Pune": "pune", "Mumbai": "mumbai", "Nashik": "nashik", "Lonavala": "lonavala", "Mahabaleshwar": "mahabaleshwar",
        "Panchgani": "panchgani", "Sinhagad Fort": "sinhagad", "Kaas Plateau": "kaas", "Malshej Ghat": "malshej",
        "Tamhini Ghat": "tamhini", "Matheran Dasturi point": "matheran", "Alibaug": "alibag", "Igatpuri": "igatpuri",
        "Bhandardara": "bhandardara"}

def slug(name):
    s = re.sub(r"\(.*?\)", "", name).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s

places = {}
for pid, e in existing.items():
    places[pid] = {**e, "csvName": None, "conf": "prototype", "note": "Prototype coordinate (approximate, 2 decimals)", "source": "prototype sample data", "isNew": False}

for name, g in geo.items():
    if name in SAME:
        pid = SAME[name]
        p = places[pid]
        p.update(lat=round(g["lat"], 5), lon=round(g["lon"], 5), csvName=name, conf=g["conf"], note=g["note"] or "Geocoded (OpenStreetMap Nominatim)",
                 source=f'OSM Nominatim: {g["display"]}' if g.get("osm") else g["display"])
        continue
    pid = slug(name)
    assert pid not in places, (pid, name)
    places[pid] = {"id": pid, "name": name, "csvName": name, "lat": round(g["lat"], 5), "lon": round(g["lon"], 5),
                   "district": (g.get("district") or "").replace(" District", "").replace(" Subdistrict", "") or None,
                   "state": g.get("state"), "conf": g["conf"], "note": g["note"],
                   "source": f'OSM Nominatim: {g["display"]}' if g.get("osm") else g["display"], "isNew": True}

json.dump(places, open(OUT, "w"), indent=1, ensure_ascii=False)
print(len(places), "places;", sum(p["isNew"] for p in places.values()), "new;",
      {c: sum(1 for p in places.values() if p["conf"] == c) for c in ["exact", "anchor", "region", "prototype"]})
