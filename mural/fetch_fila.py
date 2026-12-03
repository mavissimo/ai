"""Lê os showcases públicos do Vimeo listados abaixo e grava mural/fila.json.

Roda no GitHub Actions (disparo manual). Só lê dados públicos: título, autor,
link, duração e miniatura de cada vídeo.
"""
import json, os, sys
import requests

SHOWCASES = ["9674661", "4952892", "9685062"]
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
json.dump(out, open(os.path.join(ROOT, "fila.json"), "w"), ensure_ascii=False, indent=0)
print("total", len(out))
