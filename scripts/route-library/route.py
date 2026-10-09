"""Road distances/times for BikerSpot places using the public OSRM server (OpenStreetMap data, car profile).

1. Table service -> full pairwise matrix (distance km, duration min).
2. Route service (with steps) for every route-library leg and every pair that could cross a road two-wheelers
   may not use; any leg whose road names match BANNED is re-routed through bike-legal via points.
Checked legs are stored with basis 'checked'; matrix-only legs keep basis 'table'.
Respects the OSRM demo policy (~1 request/second), caches every response to disk.
"""
import csv, json, math, os, re, sys, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

PLACES = json.load(open(sys.argv[1]))
CSV = sys.argv[2]
VIAS = json.load(open(sys.argv[3]))
OUT = sys.argv[4]
CACHE = OUT + ".cache.json"
BASE = "https://router.project-osrm.org"

# Roads two-wheelers are barred from in/around Mumbai-Pune (verify periodically; rules change).
BANNED = re.compile(r"expressway|\bMPE\b|atal setu|trans ?harbour|eastern freeway|sea ?link|samruddhi|sambhaji maharaj coastal road|mumbai coastal road", re.I)
VIA_SETS = [["Vashi"], ["Chowk"], ["Vashi", "Chowk"], ["Vashi", "Kalamboli"], ["Vashi", "Kalamboli", "Chowk"], ["Kalamboli", "Chowk"],
            ["Kamshet"], ["Lonavala"], ["Khandala"], ["Kamshet", "Lonavala"], ["Khandala", "Chowk"], ["Lonavala", "Khandala", "Chowk"], ["Vashi", "Kalamboli", "Chowk", "Khandala"], ["Nashik"]]

cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
ids = list(PLACES)
pt = {i: (PLACES[i]["lat"], PLACES[i]["lon"]) for i in ids}

_lock = threading.Lock()
_last = [0.0]
def _throttle():
    """Global limiter: request STARTS are at least 1.0 s apart across all threads (OSRM demo policy)."""
    with _lock:
        wait = _last[0] + 1.0 - time.time()
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()

def compact(d):
    if "routes" not in d:
        return d
    return {"code": d.get("code"), "routes": [{"distance": r["distance"], "duration": r["duration"],
            "legs": [{"steps": [{k: st.get(k, "") for k in ("distance", "name", "ref")} for st in l.get("steps", [])]} for l in r["legs"]]}
            for r in d["routes"][:1]]}

def get(url):
    if url in cache:
        return cache[url]
    for attempt in range(5):
        try:
            _throttle()
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": f"BikerSpot-route-import/0.1 ({os.environ.get('BIKERSPOT_CONTACT', 'unset')})"}), timeout=90) as r:
                d = json.load(r)
            with _lock:
                d = compact(d)
                cache[url] = d
                if len(cache) % 100 == 0:
                    json.dump(cache, open(CACHE, "w"))
            return d
        except Exception as e:  # transient network/HTTP errors: back off and retry
            print("retry", attempt, e, flush=True)
            time.sleep(3 * (attempt + 1))
    raise RuntimeError("OSRM unreachable: " + url[:120])

def coords(points):
    return ";".join(f"{lon:.5f},{lat:.5f}" for lat, lon in points)

def hv(a, b):
    R = 6371; p = math.radians
    h = math.sin(p(b[0] - a[0]) / 2) ** 2 + math.cos(p(a[0])) * math.cos(p(b[0])) * math.sin(p(b[1] - a[1]) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

# ---------- 1. matrix ----------
km = {}; mins = {}
CH = 50
blocks = [ids[i:i + CH] for i in range(0, len(ids), CH)]
for bi, A in enumerate(blocks):
    for bj, B in enumerate(blocks):
        if bj < bi:
            continue
        allp = A + [x for x in B if x not in A]
        src = ";".join(str(k) for k in range(len(A)))
        dst = ";".join(str(allp.index(x)) for x in B)
        d = get(f"{BASE}/table/v1/driving/{coords([pt[x] for x in allp])}?sources={src}&destinations={dst}&annotations=distance,duration")
        assert d.get("code") == "Ok", d.get("message")
        for i, a in enumerate(A):
            for j, b in enumerate(B):
                dist, dur = d["distances"][i][j], d["durations"][i][j]
                if dist is None:
                    continue
                km[(a, b)] = dist / 1000; mins[(a, b)] = dur / 60
print("matrix pairs:", len(km), flush=True)

# ---------- 2. checked legs ----------
def road_names(route):
    names = []
    for leg in route["legs"]:
        for st in leg["steps"]:
            n = " ".join(x for x in (st.get("ref", ""), st.get("name", "")) if x).strip()
            if n and st["distance"] > 300 and n not in names:
                names.append(n)
    return names

def main_roads(route):
    """Up to 4 longest named roads, for the itinerary 'via' line."""
    acc = {}
    for leg in route["legs"]:
        for st in leg["steps"]:
            n = st.get("ref") or st.get("name")
            if n:
                acc[n] = acc.get(n, 0) + st["distance"]
    return [n for n, _ in sorted(acc.items(), key=lambda kv: -kv[1])[:4]]

def check(a, b):
    tried = []
    for vias in [[]] + VIA_SETS:
        vp = sorted([tuple(VIAS[v]) for v in vias], key=lambda p: hv(pt[a], p))
        d = get(f"{BASE}/route/v1/driving/{coords([pt[a], *vp, pt[b]])}?overview=false&steps=true")
        if d.get("code") != "Ok":
            continue
        r = d["routes"][0]
        bad = [n for n in road_names(r) if BANNED.search(n)]
        rec = {"km": r["distance"] / 1000, "min": r["duration"] / 60, "via": vias, "roads": main_roads(r), "banned": bad}
        tried.append(rec)
        if not bad:
            # prefer the first clean option unless it is an absurd detour (>45% longer than the direct car route)
            if vias and tried and rec["km"] > tried[0]["km"] * 1.45:
                continue
            return rec
    clean = [t for t in tried if not t["banned"]]
    if clean:  # only long detours were clean: take the shortest of them rather than a restricted road
        return min(clean, key=lambda t: t["km"])
    best = min(tried, key=lambda t: (len(t["banned"]), t["km"]))
    best["unresolved"] = True
    return best

rows = list(csv.DictReader(open(CSV, encoding="utf-8-sig")))
name2id = {p["csvName"]: i for i, p in PLACES.items() if p.get("csvName")}
need = set()
for x in rows:
    w = [name2id[q.strip()] for q in x["waypoints"].split("|")]
    for i in range(len(w) - 1):
        need.add((w[i], w[i + 1]))

island = {"mumbai", "elephanta-ferry-point"}
def konkan(i):  # west of the Bhor/Thal ghats, Mumbai metropolitan / Raigad / Thane belt
    lat, lon = pt[i]; return lon < 73.36 and 18.0 < lat < 19.45
def deccan(i):
    lat, lon = pt[i]; return lon >= 73.36 and 18.0 < lat < 19.45
for a in ids:
    for b in ids:
        if a == b or hv(pt[a], pt[b]) > 220:
            continue
        if a > b or (b, a) in need:
            continue  # risky planner pairs: one direction is enough (road distances are near-symmetric)
        if "elephanta-ferry-point" in (a, b):
            continue  # ferry point: kept out of the planner pool; only its library leg (Mumbai > Gateway) is checked
        if a == "mumbai" or b == "mumbai" or (konkan(a) and deccan(b)) or (deccan(a) and konkan(b)):
            need.add((a, b))
print("legs to check:", len(need), flush=True)

checked = {}
pairs = sorted(need)
done = [0]
def work(ab):
    r = check(*ab)
    with _lock:
        checked[ab] = r
        done[0] += 1
        if done[0] % 50 == 0:
            print(done[0], ab, round(r["km"], 1), r["via"], flush=True)
with ThreadPoolExecutor(max_workers=3) as ex:
    list(ex.map(work, pairs))
json.dump(cache, open(CACHE, "w"))

# ---------- 3. write ----------
legs = {}
for (a, b), v in km.items():
    if a == b:
        continue
    legs[f"{a}>{b}"] = {"km": round(v, 1), "min": round(mins[(a, b)]), "basis": "table"}
for (a, b), r in checked.items():
    legs[f"{a}>{b}"] = {"km": round(r["km"], 1), "min": round(r["min"]), "basis": "checked", "via": r["via"], "roads": r["roads"],
                        **({"unresolved": True, "banned": r["banned"]} if r.get("unresolved") else {})}
json.dump(legs, open(OUT, "w"), ensure_ascii=False)
print("legs written:", len(legs), "| checked:", len(checked), "| rerouted:", sum(1 for r in checked.values() if r["via"]),
      "| unresolved:", [(k, v["banned"]) for k, v in checked.items() if v.get("unresolved")])
