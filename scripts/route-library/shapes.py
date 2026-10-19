"""Road shapes (map lines) for the route-library legs that were turn-by-turn checked for two-wheeler-legal roads.

Uses the same OSRM public server and the same via points as route.py, so each line matches the distance the app
shows for that leg. Lines are simplified (Douglas-Peucker, ~30 m) and stored as Google-encoded polylines (precision 5).

    python3 shapes.py data/places.json data/legs.json data/vias.json data/shapes.cache.json ../../public/geo/leg-shapes.json \
        [data/planner-legs.json]

The optional last file lists extra legs ("a>b") the planner uses that route.py did not turn-by-turn check. Those are
fetched with road names and dropped if any road is one two-wheelers may not use (same rule as route.py), so the app
draws a dashed "not road-checked" line for them instead.

Respects the OSRM demo policy (one request per second) and caches every response, so a rerun only fetches what is
missing. Data © OpenStreetMap contributors (ODbL), routed by OSRM.
"""
import json, os, re, sys, time, urllib.request

PLACES, LEGS, VIAS, CACHE, OUT = (json.load(open(sys.argv[1])), json.load(open(sys.argv[2])), json.load(open(sys.argv[3])),
                                  sys.argv[4], sys.argv[5])
EXTRA = json.load(open(sys.argv[6])) if len(sys.argv) > 6 else []
# Same list as route.py: roads two-wheelers are barred from in/around Mumbai-Pune (verify periodically; rules change).
BANNED = re.compile(r"expressway|\bMPE\b|atal setu|trans ?harbour|eastern freeway|sea ?link|samruddhi|sambhaji maharaj coastal road|mumbai coastal road", re.I)
BASE = "https://router.project-osrm.org"
UA = "BikerSpot-route-shapes/0.1 (+https://github.com/neels634/BikerSpot)"
TOLERANCE = 0.0003  # degrees, roughly 30 m: invisible at riding-map zooms, cuts points ~10x

cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}


def decode(s):
    pts, i, lat, lon = [], 0, 0, 0
    while i < len(s):
        for which in (0, 1):
            shift = result = 0
            while True:
                b = ord(s[i]) - 63
                i += 1
                result |= (b & 0x1F) << shift
                shift += 5
                if b < 0x20:
                    break
            d = ~(result >> 1) if result & 1 else result >> 1
            if which == 0:
                lat += d
            else:
                lon += d
        pts.append((lat / 1e5, lon / 1e5))
    return pts


def encode(pts):
    out, plat, plon = [], 0, 0
    for lat, lon in pts:
        ilat, ilon = round(lat * 1e5), round(lon * 1e5)
        for d in (ilat - plat, ilon - plon):
            v = ~(d << 1) if d < 0 else d << 1
            while v >= 0x20:
                out.append(chr((0x20 | (v & 0x1F)) + 63))
                v >>= 5
            out.append(chr(v + 63))
        plat, plon = ilat, ilon
    return "".join(out)


def simplify(pts, tol):
    """Iterative Douglas-Peucker on lat/lon (fine for short tolerances)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (y1, x1), (y2, x2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        n = (dx * dx + dy * dy) ** 0.5 or 1e-12
        best, idx = 0.0, -1
        for k in range(a + 1, b):
            y, x = pts[k]
            dist = abs(dy * x - dx * y + x2 * y1 - y2 * x1) / n
            if dist > best:
                best, idx = dist, k
        if best > tol and idx > 0:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


last = [0.0]


def fetch(url):
    if url in cache:
        return cache[url]
    for attempt in range(5):
        try:
            wait = last[0] + 1.05 - time.time()
            if wait > 0:
                time.sleep(wait)
            last[0] = time.time()
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=90) as r:
                d = json.load(r)
            if d.get("code") != "Ok":
                raise RuntimeError(d.get("code"))
            route = d["routes"][0]
            roads = [f"{st.get('name', '')} {st.get('ref', '')}" for leg in route["legs"] for st in leg.get("steps", [])]
            cache[url] = {"km": route["distance"] / 1000, "geometry": route["geometry"], "banned": any(BANNED.search(r) for r in roads)}
            if len(cache) % 50 == 0:
                json.dump(cache, open(CACHE, "w"))
            return cache[url]
        except Exception as e:  # transient network/HTTP errors: back off and retry
            print("retry", attempt, url[-60:], e, flush=True)
            time.sleep(2 + attempt * 3)
    return None


keys = sorted(k for k, v in LEGS.items() if v.get("basis") == "checked")
shapes, mismatched, failed = {}, [], []
for n, key in enumerate(keys, 1):
    a, b = key.split(">")
    leg = LEGS[key]
    coords = [(PLACES[a]["lat"], PLACES[a]["lon"])] + [tuple(VIAS[v]) for v in leg.get("via", [])] + [(PLACES[b]["lat"], PLACES[b]["lon"])]
    url = f"{BASE}/route/v1/driving/" + ";".join(f"{lon:.6f},{lat:.6f}" for lat, lon in coords) + "?overview=full&geometries=polyline&steps=false"
    got = fetch(url)
    if not got:
        failed.append(key)
        continue
    # The line must describe the same road the app's distance came from; flag anything more than 2 % / 1 km apart.
    if abs(got["km"] - leg["km"]) > max(1.0, leg["km"] * 0.02):
        mismatched.append((key, round(got["km"], 1), leg["km"]))
    shapes[key] = encode(simplify(decode(got["geometry"]), TOLERANCE))
    if n % 100 == 0:
        print(f"{n}/{len(keys)}", flush=True)

banned = []
for key in EXTRA:
    a, b = key.split(">")
    if key not in LEGS and f"{b}>{a}" in LEGS:  # the matrix stores some pairs one way round only
        key, a, b = f"{b}>{a}", b, a
    if key in shapes or f"{b}>{a}" in shapes or key not in LEGS or a not in PLACES or b not in PLACES:
        continue
    url = (f"{BASE}/route/v1/driving/{PLACES[a]['lon']:.6f},{PLACES[a]['lat']:.6f};{PLACES[b]['lon']:.6f},{PLACES[b]['lat']:.6f}"
           "?overview=full&geometries=polyline&steps=true")
    got = fetch(url)
    if not got:
        failed.append(key)
        continue
    if got.get("banned"):
        banned.append(key)
        continue
    if abs(got["km"] - LEGS[key]["km"]) > max(1.0, LEGS[key]["km"] * 0.02):
        mismatched.append((key, round(got["km"], 1), LEGS[key]["km"]))
        continue  # don't draw a road the app's distance didn't come from
    shapes[key] = encode(simplify(decode(got["geometry"]), TOLERANCE))

json.dump(cache, open(CACHE, "w"))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as f:
    json.dump({"source": "OSRM (OpenStreetMap data, car profile, via points avoid roads closed to two-wheelers)",
               "attribution": "© OpenStreetMap contributors", "precision": 5, "legs": shapes}, f, separators=(",", ":"))
print(f"done: {len(shapes)} shapes, {len(failed)} failed, {len(mismatched)} distance mismatches, {len(banned)} extra legs on restricted roads", flush=True)
for k in banned:
    print("restricted", k, flush=True)
for m in mismatched[:30]:
    print("mismatch", *m, flush=True)
for k in failed:
    print("failed", k, flush=True)
