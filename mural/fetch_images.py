"""Baixa a imagem de capa de cada item de mural/feed.json para mural/img/<id>.jpg.

Roda no GitHub Actions. Para cada item sem imagem: usa o campo img (se for https),
a miniatura do Vimeo ou do YouTube, ou a og:image da página. Guarda o resultado em
mural/img/index.json para não repetir tentativas que já falharam três vezes.
"""
import io, json, os, re, sys
from html.parser import HTMLParser
from urllib.parse import urljoin

import requests
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(ROOT, "img")
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8"}
SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,120}$")


class Meta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found = {}

    def handle_starttag(self, tag, attrs):
        if tag != "meta":
            return
        a = dict(attrs)
        key = (a.get("property") or a.get("name") or "").lower()
        if key in ("og:image", "og:image:secure_url", "twitter:image", "twitter:image:src") and a.get("content"):
            self.found.setdefault(key, a["content"].strip())


def candidates(item):
    url = item.get("url") or ""
    img = item.get("img") or ""
    out = []
    if img.startswith("https://"):
        out.append(img)
    m = re.search(r"vimeo\.com/(?:.*/)?(\d{6,})", url)
    if m:
        out.append("https://vumbnail.com/%s.jpg" % m.group(1))
    m = re.search(r"(?:youtube\.com/watch\?v=|youtu\.be/)([\w-]{11})", url)
    if m:
        out.append("https://i.ytimg.com/vi/%s/maxresdefault.jpg" % m.group(1))
        out.append("https://i.ytimg.com/vi/%s/hqdefault.jpg" % m.group(1))
    if url.startswith("https://"):
        try:
            r = requests.get(url, headers=UA, timeout=25)
            if r.ok and "html" in r.headers.get("content-type", ""):
                p = Meta()
                p.feed(r.text[:400000])
                for k in ("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"):
                    if k in p.found:
                        out.append(urljoin(r.url, p.found[k]))
        except Exception as e:  # noqa: BLE001
            print("  página falhou:", type(e).__name__)
    seen, uniq = set(), []
    for u in out:
        if u.startswith("https://") and u not in seen:
            seen.add(u)
            uniq.append(u)
    return uniq


def fetch(src, dest):
    r = requests.get(src, headers=UA, timeout=40, stream=True)
    r.raise_for_status()
    data = r.raw.read(15 * 1024 * 1024 + 1, decode_content=True)
    if len(data) > 15 * 1024 * 1024:
        raise ValueError("arquivo grande demais")
    im = Image.open(io.BytesIO(data))
    im.load()
    if im.width < 200 or im.height < 120:
        raise ValueError("imagem pequena demais")
    im = im.convert("RGB")
    im.thumbnail((1100, 1600))
    im.save(dest, "JPEG", quality=84, optimize=True, progressive=True)


def main():
    os.makedirs(IMG, exist_ok=True)
    feed = json.load(open(os.path.join(ROOT, "feed.json"), encoding="utf-8"))
    nxt = os.path.join(ROOT, "fila_next.json")
    if os.path.exists(nxt):
        feed = {"items": list(feed.get("items", [])) + list(json.load(open(nxt, encoding="utf-8")).get("items", []))}
    idx_path = os.path.join(IMG, "index.json")
    idx = json.load(open(idx_path, encoding="utf-8")) if os.path.exists(idx_path) else {}
    done = 0
    for item in feed.get("items", []):
        iid = str(item.get("id") or "")
        if not SAFE_ID.match(iid):
            continue
        dest = os.path.join(IMG, iid + ".jpg")
        st = idx.get(iid, {})
        if os.path.exists(dest):
            idx[iid] = {"ok": True, "src": st.get("src", "")}
            continue
        if st.get("tries", 0) >= 3:
            continue
        print(iid)
        ok = False
        for src in candidates(item):
            try:
                fetch(src, dest)
                idx[iid] = {"ok": True, "src": src}
                ok = True
                done += 1
                break
            except Exception as e:  # noqa: BLE001
                print("  falhou:", src[:90], type(e).__name__)
        if not ok:
            idx[iid] = {"ok": False, "tries": st.get("tries", 0) + 1}
    json.dump(idx, open(idx_path, "w", encoding="utf-8"), ensure_ascii=False, indent=0, sort_keys=True)
    print("novas imagens:", done)


if __name__ == "__main__":
    sys.exit(main())
