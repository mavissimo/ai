  // ── "Em breve": a arte que ocupa o lugar do filme enquanto ele não é publicado pelo controle ──
  // Os anéis de pontos do selo dos 70 anos, ampliados, com as bolinhas coloridas do livro. O fundo é a cor
  // do fotógrafo, e o sorteio (fixo, pelo id) dá a cada filme um desenho próprio.
  const CORES_BREVE = ["#F5D775", "#4E9DBE", "#AB3438", "#E6AC5A", "#FDEED9"];
  function arteEmBreve(id, fundo) {
    let s = 7; for (const c of id) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    const sorte = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const p = document.createElement("i"); p.style.color = fundo; document.body.append(p);
    const [r, g, b] = getComputedStyle(p).color.match(/[\d.]+/g).map(Number); p.remove();
    const longe = (h) => Math.hypot(parseInt(h.slice(1, 3), 16) - r, parseInt(h.slice(3, 5), 16) - g, parseInt(h.slice(5, 7), 16) - b) > 110;
    const cores = CORES_BREVE.filter(longe); // nenhuma bolinha some no fundo
    const cx = 1150, cy = 450, aneis = [];
    for (let i = 0; i < 8; i++) {
      const R = 205 + i * 88, n = Math.round((2 * Math.PI * R) / 76), gira = sorte() * 0.5, pts = [];
      for (let k = 0; k < n; k++) {
        const a = ((k + gira) / n) * 2 * Math.PI, t = (Math.cos(a) + 0.42) / 1.42; // cresce para a direita, some à esquerda, como no selo
        const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
        if (t > 0.04 && x < 1640 && y > -40 && y < 940) pts.push([x, y, 5 + 20 * t, t]);
      }
      const visiveis = pts.filter(([x, y, , t]) => t > 0.45 && x < 1560 && y > 50 && y < 850);
      const cor = new Map(); for (let q = 0; q < (i % 3 === 1 ? 2 : 1) && visiveis.length; q++) cor.set(visiveis[Math.floor(sorte() * visiveis.length)], cores[(i + q * 2) % cores.length]);
      aneis.push(`<g style="--i:${i}">${pts.map((d) => `<circle cx="${d[0].toFixed(1)}" cy="${d[1].toFixed(1)}" r="${(cor.has(d) ? Math.max(d[2], 21) : d[2]).toFixed(1)}"${cor.has(d) ? ` fill="${cor.get(d)}"` : ""}/>`).join("")}</g>`);
    }
    return `<svg class="eb-arte" viewBox="0 0 1600 900" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><circle class="eb-sol" cx="${cx}" cy="${cy}" r="112" fill="${longe("#F5D775") ? "#F5D775" : "#FFFFFF"}"/>${aneis.join("")}</svg>`;
  }
  const emBreveHTML = (v, cor) => `<div class="player em-breve" style="--pc:${cor}" role="img" aria-label="${esc(v.titulo)}: em breve">
      ${arteEmBreve(v.id, cor)}
      <span class="eb-filme">${esc(v.titulo)} · ${esc(v.duracao)}</span>
      <strong class="eb-texto">Em<br>breve</strong>
    </div>`;
