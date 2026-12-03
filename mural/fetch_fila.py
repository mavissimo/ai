"""Lê os showcases públicos do Vimeo listados abaixo e grava mural/fila.json.

Roda no GitHub Actions (disparo manual). Só lê dados públicos: título, autor,
link, duração e miniatura de cada vídeo.
"""
import json, os, sys
import requests

SHOWCASES = ["9674661", "4952892", "9685062", "9329224", "8232348"]
VIDEOS = ["1052229239", "275803520"]
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
ROOT = os.path.dirname(os.path.abspath(__file__))

s = requests.Session()
s.headers.update(UA)
r = s.get("https://vimeo.com/_next/jwt", headers={"X-Requested-With": "XMLHttpRequest"}, timeout=30)
print("jwt", r.status_code)
r.raise_for_status()
tok = r.json()["token"]
out = []
for sid in SHOWCASES:
    meta = s.get("https://api.vimeo.com/albums/%s?fields=name" % sid, headers={"Authorization": "jwt " + tok}, timeout=30)
    name = meta.json().get("name", sid) if meta.ok else sid
    url = "https://api.vimeo.com/albums/%s/videos?per_page=100&fields=name,link,user.name,duration,pictures.base_link" % sid
    n = 0
    while url and n < 20:
        d = s.get(url, headers={"Authorization": "jwt " + tok}, timeout=40)
        print(sid, d.status_code)
        d.raise_for_status()
        j = d.json()
        for v in j.get("data", []):
            out.append({"sc": name, "t": v.get("name"), "u": (v.get("user") or {}).get("name"), "l": v.get("link"),
                        "d": v.get("duration"), "p": (v.get("pictures") or {}).get("base_link")})
        nxt = (j.get("paging") or {}).get("next")
        url = "https://api.vimeo.com" + nxt if nxt else None
        n += 1
for vid in VIDEOS:
    d = s.get("https://api.vimeo.com/videos/%s?fields=name,link,user.name,duration,pictures.base_link" % vid, headers={"Authorization": "jwt " + tok}, timeout=30)
    print("video", vid, d.status_code)
    if d.ok:
        v = d.json()
        out.append({"sc": "Avulsos", "t": v.get("name"), "u": (v.get("user") or {}).get("name"), "l": v.get("link") or "https://vimeo.com/" + vid,
                    "d": v.get("duration"), "p": (v.get("pictures") or {}).get("base_link")})

# Directors' Library: lista os filmes pelo sitemap do site
import re, xml.etree.ElementTree as ET
dl = []
try:
    seen = set()
    queue = ["https://www.directorslibrary.com/sitemap.xml"]
    urls = []
    while queue and len(seen) < 30:
        u = queue.pop(0)
        if u in seen:
            continue
        seen.add(u)
        r = s.get(u, timeout=30)
        print("dl sitemap", u, r.status_code, len(r.text))
        if not r.ok:
            continue
        locs = re.findall(r"<loc>([^<]+)</loc>", r.text)
        for l in locs:
            (queue if l.endswith(".xml") else urls).append(l.strip())
    print("dl urls", len(urls))
    # filmes: entradas dos video-sitemaps, com data e imagem
    films = []
    for sm in [x for x in seen if "video-sitemap" in x]:
        r = s.get(sm, timeout=30)
        for blk in re.findall(r"<url>(.*?)</url>", r.text, re.S):
            loc = re.search(r"<loc>([^<]+)</loc>", blk)
            if not loc:
                continue
            lm = re.search(r"<lastmod>([^<]+)</lastmod>", blk)
            img = re.search(r"<image:loc>([^<]+)</image:loc>", blk)
            films.append((lm.group(1) if lm else "", loc.group(1).strip(), img.group(1).strip() if img else ""))
    films.sort(reverse=True)
    print("dl films", len(films))
    for lm, loc, img in films[:600]:
        slug = loc.rstrip("/").split("/")[-1]
        t = re.sub(r"-+", " ", slug).strip().title()
        out.append({"sc": "Directors' Library", "t": t, "u": "", "l": loc, "d": 0, "p": img})
except Exception as e:
    print("dl erro", e)
json.dump(out, open(os.path.join(ROOT, "fila.json"), "w"), ensure_ascii=False, indent=0)
print("total", len(out))
