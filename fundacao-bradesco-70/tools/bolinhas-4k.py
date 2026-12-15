#!/usr/bin/env python3
"""Quadros 4K (3840×2160) com as bolinhas da identidade dos 70 anos, para montar uma animação.

Regra da identidade: todas as bolinhas do mesmo tamanho (no site, 2,5% do lado menor da tela,
o tamanho do livro). Só mudam a posição e a cor. Como nas páginas do livro: poucas, soltas,
nunca encostadas, e um grupinho solto num dos cantos.

Uso:  python3 tools/bolinhas-4k.py [pasta] [quantos] [semente]
Sai:  pasta/branco/bolinhas-01.png …   (fundo branco, como a folha de rosto do site)
      pasta/transparente/bolinhas-01.png … (sem fundo, para pôr por cima de outra coisa)
      pasta/previa.gif (pequena, só para ver o movimento)
"""
import math, os, random, sys
from PIL import Image, ImageDraw

L, A = 3840, 2160
DOT = round(0.025 * A)          # 54 px: o --dot da abertura do site (2,5vmin)
SS = 4                          # desenha 4× maior e reduz: borda lisa
CORES = {"vermelho": "#AB3438", "amarelo": "#F5D775", "laranja": "#E6AC5A",
         "azul": "#4E9DBE", "roxo": "#613CAD"}   # creme fica de fora: some no branco
MARGEM = DOT * 2                # nenhuma bolinha cortada na borda
LONGE = DOT * 5                 # distância mínima entre as soltas
PERTO = DOT * 2.2               # distância no grupinho (soltas, mas juntas)


def quadro(rng):
    pts = []

    def cabe(x, y, minimo):
        return all(math.hypot(x - a, y - b) >= minimo for a, b, _ in pts)

    def cor_nova(x, y):
        vizinhas = {c for a, b, c in pts if math.hypot(x - a, y - b) < DOT * 9}
        livres = [c for c in CORES if c not in vizinhas] or list(CORES)
        return rng.choice(livres)

    # grupinho de 3 a 5 num canto sorteado
    cx = rng.choice([rng.uniform(0.08, 0.3), rng.uniform(0.7, 0.92)]) * L
    cy = rng.choice([rng.uniform(0.12, 0.3), rng.uniform(0.7, 0.88)]) * A
    alvo = rng.randint(3, 5)
    for _ in range(400):
        if len(pts) == alvo:
            break
        x, y = cx + rng.gauss(0, DOT * 2.6), cy + rng.gauss(0, DOT * 2.6)
        if MARGEM < x < L - MARGEM and MARGEM < y < A - MARGEM and cabe(x, y, PERTO):
            pts.append((x, y, cor_nova(x, y)))

    # soltas pela tela
    alvo = len(pts) + rng.randint(7, 11)
    for _ in range(5000):
        if len(pts) == alvo:
            break
        x, y = rng.uniform(MARGEM, L - MARGEM), rng.uniform(MARGEM, A - MARGEM)
        if cabe(x, y, LONGE):
            pts.append((x, y, cor_nova(x, y)))
    return pts


def desenha(pts, fundo):
    img = Image.new("RGBA", (L * SS, A * SS), fundo)
    d = ImageDraw.Draw(img)
    r = DOT * SS / 2
    for x, y, c in pts:
        d.ellipse((x * SS - r, y * SS - r, x * SS + r, y * SS + r), fill=CORES[c])
    return img.resize((L, A), Image.LANCZOS)


def main():
    pasta = sys.argv[1] if len(sys.argv) > 1 else "bolinhas-4k"
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 20
    rng = random.Random(int(sys.argv[3]) if len(sys.argv) > 3 else 70)
    for sub in ("branco", "transparente"):
        os.makedirs(os.path.join(pasta, sub), exist_ok=True)
    previa = []
    for i in range(1, n + 1):
        pts = quadro(rng)
        nome = f"bolinhas-{i:02d}.png"
        branco = desenha(pts, (255, 255, 255, 255)).convert("RGB")
        branco.save(os.path.join(pasta, "branco", nome), optimize=True)
        desenha(pts, (255, 255, 255, 0)).save(os.path.join(pasta, "transparente", nome), optimize=True)
        previa.append(branco.resize((960, 540), Image.LANCZOS))
        print(f"{nome}: {len(pts)} bolinhas")
    previa[0].save(os.path.join(pasta, "previa.gif"), save_all=True, append_images=previa[1:],
                   duration=500, loop=0)


if __name__ == "__main__":
    main()
