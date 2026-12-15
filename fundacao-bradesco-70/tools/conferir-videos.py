#!/usr/bin/env python3
# Confere a pasta dos vídeos finais antes de mandar ao Bradesco: nome exato de cada um dos 41 filmes,
# o que falta, o que sobra (com o nome mais parecido), e se cada MP4 serve para a internet:
# índice no início (fast start), imagem H.264, som AAC, tamanho da imagem, duração e peso.
# Uso: tools/conferir-videos.py [pasta dos vídeos]   (padrão: Dropbox/AI/FB70 pacote Bradesco/so site e videos/videos)
import difflib, os, pathlib, struct, sys

BASE = pathlib.Path.home() / "Library/CloudStorage/Dropbox/AI/FB70 pacote Bradesco/so site e videos"
pasta = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else BASE / "videos")
lista = BASE / "fb70-site-dos-filmes/NOMES DOS VIDEOS.txt"
if not lista.exists(): sys.exit(f"Falta {lista}. Rode antes tools/empacotar-site.sh.")
esperados = dict(l.split(None, 1) for l in lista.read_text(encoding="utf-8").splitlines() if l.strip())

def caixas(f, ini, fim):
    """Caixas MP4 entre ini e fim: (tipo, início dos dados, fim)."""
    f.seek(ini)
    while ini + 8 <= fim:
        f.seek(ini); cab = f.read(8)
        if len(cab) < 8: return
        tam, tipo = struct.unpack(">I4s", cab); dados = ini + 8
        if tam == 1: tam = struct.unpack(">Q", f.read(8))[0]; dados += 8
        elif tam == 0: tam = fim - ini
        if tam < 8: return
        yield tipo.decode("latin-1"), dados, ini + tam
        ini += tam

mb = lambda n: f"{n / 1e6:,.{0 if n >= 1e7 else 1}f}".replace(",", "_").replace(".", ",").replace("_", ".")

def examina(p):
    """Devolve (problemas, resumo) de um MP4."""
    prob, info, tam = [], {}, p.stat().st_size
    with open(p, "rb") as f:
        topo = list(caixas(f, 0, tam))
        ordem = [t for t, _, _ in topo]
        if "moov" not in ordem: return ["não é um MP4 válido (sem índice)"], ""
        if "mdat" in ordem and ordem.index("mdat") < ordem.index("moov"): prob.append("sem fast start (índice no fim): demora a começar")
        _, a, b = topo[ordem.index("moov")]
        f.seek(a); moov = f.read(min(b - a, 64 << 20))
    i = moov.find(b"mvhd")
    if i > 0:
        v = moov[i + 4]
        esc, dur = struct.unpack(">IQ", moov[i + 24:i + 36]) if v == 1 else struct.unpack(">II", moov[i + 16:i + 24])
        if esc: info["dur"] = dur / esc
    for cod, nome in ((b"avc1", "H.264"), (b"avc3", "H.264"), (b"hvc1", "HEVC"), (b"hev1", "HEVC"), (b"av01", "AV1"), (b"vp09", "VP9"), (b"apcn", "ProRes"), (b"apch", "ProRes")):
        j = moov.find(cod)
        if j > 0 and moov[j - 4:j] != b"\0\0\0\0":
            info["video"] = nome; info["w"], info["h"] = struct.unpack(">HH", moov[j + 28:j + 32]); break
    info["som"] = "AAC" if b"mp4a" in moov else ("sem som" if b"soun" not in moov else "outro")
    if info.get("video") != "H.264": prob.append(f"imagem em {info.get('video', '?')}: precisa ser H.264")
    if info["som"] != "AAC": prob.append(f"som: {info['som']}")
    if info.get("w") and (info["w"] > 1920 or info["h"] > 1080): prob.append(f"imagem grande demais ({info['w']}×{info['h']})")
    if info.get("dur") and tam * 8 / info["dur"] > 12e6: prob.append(f"pesado demais ({tam * 8 / info['dur'] / 1e6:.0f} Mb/s; o ideal é 8 a 10)")
    d = info.get("dur", 0)
    resumo = f"{info.get('video', '?')} {info.get('w', '?')}×{info.get('h', '?')} · {info['som']} · {int(d // 60)}:{int(d % 60):02d} · {mb(tam)} MB"
    return prob, resumo

if not pasta.is_dir(): sys.exit(f"Pasta não encontrada: {pasta}")
achados = {p.name: p for p in pasta.iterdir() if p.is_file() and not p.name.startswith(".")}
ok = ruins = 0
print(f"\n{pasta}\n")
for nome, filme in esperados.items():
    p = achados.pop(nome, None)
    if not p: print(f"  ·  {filme:<34} falta  {nome}"); continue
    prob, resumo = examina(p)
    if prob: ruins += 1; print(f"  ✗  {filme:<34} {resumo}\n       " + "\n       ".join(prob))
    else: ok += 1; print(f"  ✓  {filme:<34} {resumo}")
sobras = sorted(achados)
if sobras:
    print("\n  Arquivos com nome fora da lista (o site não os enxerga):")
    for s in sobras:
        perto = difflib.get_close_matches(s.lower(), esperados, 1, 0.6)
        print(f"  ?  {s}" + (f"  →  seria {perto[0]}?" if perto else ""))
print(f"\n  {ok} prontos · {ruins} com problema · {len(esperados) - ok - ruins} faltando · {len(sobras)} fora da lista\n")
sys.exit(1 if ruins or sobras else 0)
