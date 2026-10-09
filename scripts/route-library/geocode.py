"""Geocode BikerSpot route anchors with OpenStreetMap Nominatim.

Each CSV place maps to an ordered list of queries (first hit inside the Maharashtra/Saputara box wins) and a
confidence: 'exact' = the named feature itself; 'anchor' = the CSV name is a vague region ("countryside",
"waterfall region", "corridor", "base") so we pin it to the nearest named village/town/feature.
Respects the Nominatim usage policy: 1 request/second, identifying User-Agent, results cached to disk.
"""
import json, os, sys, time, urllib.parse, urllib.request

OUT = sys.argv[1]
CONTACT = os.environ.get("BIKERSPOT_CONTACT")  # required by the Nominatim usage policy (an email or URL)
if not CONTACT:
    sys.exit("Set BIKERSPOT_CONTACT to a contact email/URL (Nominatim usage policy).")
UA = f"BikerSpot-route-import/0.1 ({CONTACT})"
VIEWBOX = "72.6,21.3,76.0,16.8"  # lon_min,lat_max,lon_max,lat_min (Maharashtra west + Saputara)

# place -> (queries, confidence, note)
P = {
 # existing prototype destinations (refresh coordinates)
 "Pune": (["Shivajinagar, Pune"], "exact", "City reference point: Shivajinagar"),
 "Mumbai": (["Dadar, Mumbai"], "exact", "City reference point: Dadar"),
 "Nashik": (["CBS, Nashik", "Nashik"], "exact", "City reference point: Nashik CBS / city centre"),
 "Lonavala": (["Lonavala"], "exact", ""),
 "Khandala": (["Khandala, Maval", "Khandala, Lonavala"], "exact", "Khandala near Lonavala (Pune district), not Khandala in Satara"),
 "Mahabaleshwar": (["Mahabaleshwar"], "exact", ""),
 "Panchgani": (["Panchgani"], "exact", ""),
 "Sinhagad Fort": (["Sinhagad Fort", "Sinhagad"], "exact", ""),
 "Kaas Plateau": (["Kaas Plateau", "Kas Lake", "Kas, Jaoli"], "exact", ""),
 "Malshej Ghat": (["Malshej Ghat", "Malshej"], "exact", ""),
 "Tamhini Ghat": (["Tamhini Ghat", "Tamhini"], "exact", ""),
 "Matheran Dasturi point": (["Dasturi Naka, Matheran", "Dasturi, Matheran", "Matheran"], "anchor", "Vehicle-free town: ride ends at Dasturi Naka parking"),
 "Alibaug": (["Alibag"], "exact", ""),
 "Igatpuri": (["Igatpuri"], "exact", ""),
 "Bhandardara": (["Bhandardara"], "exact", ""),
 # new places
 "Akole countryside": (["Akole, Ahmednagar", "Akole"], "anchor", "Pinned to Akole town"),
 "Alandi": (["Alandi, Pune", "Alandi"], "exact", ""),
 "Alephata countryside": (["Alephata", "Ale, Junnar"], "anchor", "Pinned to Alephata junction"),
 "Anjaneri Fort base": (["Anjaneri, Nashik", "Anjaneri"], "anchor", "Pinned to Anjaneri village (fort trek starts here)"),
 "Ankai-Tankai Fort base": (["Ankai Fort", "Ankai, Yeola", "Ankai"], "anchor", "Pinned to Ankai"),
 "Awas Beach": (["Awas Beach", "Awas, Alibag", "Awas"], "exact", ""),
 "Bamnoli": (["Bamnoli, Satara", "Bamnoli"], "exact", ""),
 "Baramati": (["Baramati"], "exact", ""),
 "Bedse Caves": (["Bedse Caves", "Bedse"], "exact", ""),
 "Bhaja Caves": (["Bhaja Caves", "Bhaje"], "exact", ""),
 "Bhatsa Dam region": (["Bhatsa Dam", "Bhatsanagar"], "anchor", "Pinned to Bhatsa Dam"),
 "Bhavali Dam": (["Bhavli Dam", "Bhavali Dam", "Bhavli, Igatpuri"], "exact", ""),
 "Bhivpuri waterfall region": (["Bhivpuri", "Bhivpuri Road"], "anchor", "Pinned to Bhivpuri"),
 "Bhor": (["Bhor, Pune", "Bhor"], "exact", ""),
 "Brahmagiri foothills": (["Brahmagiri, Trimbakeshwar", "Brahmagiri hill"], "anchor", "Pinned to Brahmagiri hill"),
 "Chandwad": (["Chandwad, Nashik", "Chandwad Taluka"], "exact", ""),
 "Dabhosa waterfall region": (["Dabhosa", "Dabhosa Waterfall"], "anchor", "Pinned to Dabhosa"),
 "Deolali Camp": (["Deolali Camp", "Devlali"], "exact", ""),
 "Dhodap Fort base": (["Dhodap", "Dhodap Fort"], "anchor", "Pinned to Dhodap"),
 "Dhom Dam": (["Dhom Dam", "Dhom, Wai"], "exact", ""),
 "Dindori": (["Dindori, Nashik", "Dindori"], "exact", ""),
 "Dugarwadi waterfall region": (["Dugarwadi Waterfall", "Dugarwadi, Trimbakeshwar", "Dugarwadi"], "anchor", "Pinned to Dugarwadi"),
 "Elephanta ferry point (Gateway)": (["Gateway of India"], "exact", "Ferry point; Elephanta itself is by boat"),
 "Gangapur Dam": (["Gangapur Dam, Nashik", "Gangapur Dam"], "exact", ""),
 "Gangapur backwaters": (["Gangapur Dam, Nashik"], "anchor", "Approximate: reservoir backwater area"),
 "Harihar Fort base (Nirgudpada)": (["Nirgudpada", "Harshewadi", "Harihar Fort"], "anchor", "Pinned to Nirgudpada / Harshewadi"),
 "Harishchandragad base (Pachnai region)": (["Pachnai", "Harishchandragad"], "anchor", "Pinned to Pachnai"),
 "Hatgad Fort base": (["Hatgad, Surgana", "Hatgad"], "anchor", "Pinned to Hatgad"),
 "Imagicaa-Khopoli corridor": (["Imagicaa", "Khalapur"], "anchor", "Pinned to Imagicaa theme park, Khalapur"),
 "Jawhar": (["Jawhar"], "exact", ""),
 "Jejuri": (["Jejuri"], "exact", ""),
 "Junnar": (["Junnar"], "exact", ""),
 "Kalsubai base (Bari)": (["Bari, Akole", "Bari, Ahmednagar", "Kalsubai"], "anchor", "Pinned to Bari village (Kalsubai trek base)"),
 "Kamshet": (["Kamshet"], "exact", ""),
 "Karjat": (["Karjat, Raigad", "Karjat"], "exact", ""),
 "Karla Caves": (["Karla Caves", "Karle Caves", "Karla, Maval"], "exact", ""),
 "Karnala Bird Sanctuary": (["Karnala Bird Sanctuary", "Karnala"], "exact", ""),
 "Kashid Beach": (["Kashid Beach", "Kashid"], "exact", ""),
 "Khadakwasla Dam": (["Khadakwasla Dam", "Khadakwasla"], "exact", ""),
 "Khopoli": (["Khopoli"], "exact", ""),
 "Kondana Caves": (["Kondana Caves", "Kondivade, Karjat"], "exact", ""),
 "Korlai Fort base": (["Korlai Fort", "Korlai"], "anchor", "Pinned to Korlai"),
 "Koyna backwaters viewpoint": (["Koyna Dam", "Koynanagar"], "anchor", "Interpreted as Koyna Dam area — verify which viewpoint is intended"),
 "Lavasa": (["Lavasa"], "exact", ""),
 "Lenyadri Caves": (["Lenyadri", "Lenyadri Caves"], "exact", ""),
 "Lohagad Fort base": (["Lohagadwadi", "Lohagad"], "anchor", "Pinned to Lohagadwadi (base village)"),
 "Mandwa Jetty": (["Mandwa Jetty, Alibag", "Mandwa, Alibag", "Mandwa Port"], "exact", ""),
 "Manmad countryside": (["Manmad"], "anchor", "Pinned to Manmad town"),
 "Menavali Ghat": (["Menavali Ghat", "Menavli, Wai", "Menavli"], "exact", ""),
 "Morgaon": (["Morgaon, Baramati", "Morgaon"], "exact", ""),
 "Mulher Fort base": (["Mulher, Satana", "Mulher"], "anchor", "Pinned to Mulher village"),
 "Mulshi Dam": (["Mulshi Dam", "Mulshi"], "exact", ""),
 "Murud-Janjira": (["Murud Janjira", "Murud, Raigad"], "exact", ""),
 "Nagaon Beach": (["Nagaon Beach", "Nagaon, Alibag"], "exact", ""),
 "Nandur Madhmeshwar": (["Nandur Madhmeshwar Bird Sanctuary", "Nandur Madhyameshwar", "Nandur Madhameshwar Dam"], "exact", ""),
 "Naneghat viewpoint approach": (["Naneghat", "Nane Ghat"], "anchor", "Pinned to Naneghat"),
 "Neral": (["Neral"], "exact", ""),
 "Niphad vineyards": (["Niphad"], "anchor", "Pinned to Niphad town"),
 "Nira river countryside": (["Nira, Purandar", "Nira, Pune"], "anchor", "Pinned to Nira town"),
 "Ozar": (["Ozar, Junnar", "Vighnahar Ganapati Ozar"], "exact", "Ozar Vighnahar (Junnar), not Ozar near Nashik"),
 "Ozar near Dindori": (["Ozar, Niphad", "Ozar, Nashik"], "anchor", "Ozar town, Nashik district — verify intended spot"),
 "Panshet Dam": (["Panshet Dam", "Panshet"], "exact", ""),
 "Panvel countryside": (["Panvel"], "anchor", "Pinned to Panvel"),
 "Pashan Lake": (["Pashan Lake"], "exact", ""),
 "Pawna Lake": (["Pavana Lake", "Pavana Dam", "Pawna Nagar"], "exact", ""),
 "Peint countryside": (["Peth, Nashik", "Peth"], "anchor", "Pinned to Peth (Peint) town"),
 "Peth Fort base (Kothaligad)": (["Kothaligad", "Peth, Karjat"], "anchor", "Pinned to Peth village / Kothaligad"),
 "Pimpri-Chinchwad heritage loop": (["Chinchwad"], "anchor", "Pinned to Chinchwad"),
 "Rajgad Fort base": (["Gunjavane", "Rajgad Fort"], "anchor", "Pinned to Gunjavane (base village)"),
 "Ramkund and Panchavati loop": (["Ramkund, Nashik", "Panchavati, Nashik"], "exact", ""),
 "Ramshej Fort base": (["Ramshej", "Ramshej Fort"], "anchor", "Pinned to Ramshej"),
 "Randha Falls": (["Randha Falls, Akole", "Randha Waterfall", "Randha, Akola"], "exact", ""),
 "Revdanda": (["Revdanda Fort", "Revdanda Beach", "Revdanda, Alibag Taluka"], "exact", ""),
 "Salher Fort base": (["Salher", "Waghambe"], "anchor", "Pinned to Salher village"),
 "Sandhan Valley base (Samrad)": (["Samrad, Akole", "Samrad"], "anchor", "Pinned to Samrad village"),
 "Saputara": (["Saputara"], "exact", ""),
 "Satara": (["Satara"], "exact", ""),
 "Shahapur countryside": (["Shahapur, Thane", "Shahapur"], "anchor", "Pinned to Shahapur town"),
 "Shirdi": (["Shirdi"], "exact", ""),
 "Shivneri Fort base": (["Shivneri Fort, Junnar", "Shivneri Fort"], "anchor", "Pinned to Shivneri"),
 "Siddhagad base": (["Siddhagad", "Narivali, Murbad"], "anchor", "Pinned to Siddhagad"),
 "Sinnar": (["Sinnar"], "exact", ""),
 "Someshwar Waterfall": (["Someshwar Waterfall, Nashik", "Someshwar, Nashik"], "exact", ""),
 "Sula Vineyards area": (["Sula Vineyards", "Sula Vineyard"], "exact", ""),
 "Surgana countryside": (["Surgana"], "anchor", "Pinned to Surgana town"),
 "Tapola": (["Tapola, Jaoli", "Tapola village", "Tapola, Satara"], "exact", ""),
 "Thoseghar Waterfall": (["Thoseghar Falls", "Thoseghar Waterfalls", "Thoseghar, Satara Taluka"], "exact", ""),
 "Tikona Fort base": (["Tikona Peth", "Tikona Fort", "Tikona"], "anchor", "Pinned to Tikona base"),
 "Torna Fort base": (["Velhe, Pune", "Velhe", "Torna Fort"], "anchor", "Pinned to Velhe (base village)"),
 "Trimbak foothills": (["Trimbak"], "anchor", "Pinned to Trimbak town"),
 "Trimbakeshwar": (["Trimbakeshwar Temple", "Trimbakeshwar"], "exact", ""),
 "Umbrella Falls region": (["Umbrella Fall", "Bhandardara Umbrella Falls"], "anchor", "Approximate: Bhandardara dam spillway area"),
 "Vaitarna Dam viewpoint region": (["Vaitarna Dam", "Upper Vaitarna"], "anchor", "Ambiguous (Upper/Middle/Lower Vaitarna) — verify"),
 "Vani Saptashrungi base": (["Nanduri, Kalwan", "Saptashrungi"], "anchor", "Pinned to Nanduri / Saptashrungi"),
 "Varandha Ghat": (["Varandha Ghat", "Varandha"], "exact", ""),
 "Varasgaon Dam": (["Varasgaon Dam", "Varasgaon"], "exact", ""),
 "Vasind": (["Vasind"], "exact", ""),
 "Vetal Tekdi perimeter": (["Vetal Tekdi"], "anchor", "Pinned to Vetal Tekdi"),
 "Vihigaon waterfall region": (["Vihigaon Waterfall", "Vihigaon, Shahapur", "Vihigaon, Kasara", "Vihigaon"], "anchor", "Pinned to Vihigaon"),
 "Visapur Fort base": (["Visapur Fort", "Visapur, Maval"], "anchor", "Pinned to Visapur"),
 "Wai": (["Wai, Satara", "Wai"], "exact", ""),
 "Wilson Dam": (["Wilson Dam", "Bhandardara Dam"], "exact", ""),
 "Yeola": (["Yeola"], "exact", ""),
}

cache = json.load(open(OUT)) if os.path.exists(OUT) else {}

def q(text):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": text, "format": "jsonv2", "limit": 1, "countrycodes": "in", "viewbox": VIEWBOX, "bounded": 1, "addressdetails": 1})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    time.sleep(1.1)
    return data[0] if data else None

for name, (queries, conf, note) in P.items():
    if name in cache and cache[name].get("lat"):
        continue
    hit, used = None, None
    for text in queries:
        try:
            hit = q(text)
        except Exception as e:  # network/HTTP error: record and continue
            print("ERR", name, text, e, flush=True)
            hit = None
        if hit:
            used = text
            break
    a = (hit or {}).get("address", {})
    cache[name] = {
        "query": used, "conf": conf, "note": note,
        "lat": float(hit["lat"]) if hit else None, "lon": float(hit["lon"]) if hit else None,
        "display": hit.get("display_name") if hit else None,
        "osm": f'{hit.get("category")}/{hit.get("type")}' if hit else None,
        "district": a.get("state_district") or a.get("county") if hit else None,
        "state": a.get("state") if hit else None,
        "fallback_used": bool(hit) and used != queries[0],
    }
    print(("OK " if hit else "MISS"), name, "<-", used, "|", (hit or {}).get("display_name", "")[:90], flush=True)
    json.dump(cache, open(OUT, "w"), indent=1, ensure_ascii=False)
print("done", sum(1 for v in cache.values() if v["lat"]), "/", len(P))
