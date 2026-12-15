// Liga o mapa aos vídeos sem nenhuma lista para editar: o filme cujo arquivo está na pasta videos/
// (videos/<id>.mp4, nomes no LEIA-ME) toca; os outros aparecem como "Em breve".
// O avatar de cada fotógrafo é o arquivo fotografos/<id>.jpg; sem ele, vale o recorte da capa do livro.
(() => {
  "use strict";
  window.VIDEO_LINKS = {};
  window.DOC_EM_BREVE = true;
  const D = window.DOCUMENTARIO, ids = [D.filme.id, D.trailer.id];
  window.ESCOLAS.forEach((e) => e.visita && ids.push(e.visita.id));
  window.FOTOGRAFOS.forEach((f) => {
    f.pilulas.forEach((p) => ids.push(p.id));
    f.retrato = f.retrato || `fotografos/${f.id}.jpg`;
  });
  const curto = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h.toString(36); };
  // servidores que devolvem a página de erro com status 200 não passam por aqui: o tipo não é de vídeo
  const ehVideo = (r) => r.ok && !/text\/|json|xml/i.test(r.headers.get("content-type") || "") && r.headers.get("content-length") !== "0";
  async function confere(id, sinal) {
    const url = `videos/${id}.mp4`;
    let r = await fetch(url, { method: "HEAD", cache: "no-cache", signal: sinal });
    if (r.status === 405 || r.status === 501) { // servidor sem HEAD: pede só o primeiro byte e larga o resto
      const corta = new AbortController();
      sinal.addEventListener("abort", () => corta.abort());
      r = await fetch(url, { headers: { Range: "bytes=0-0" }, cache: "no-cache", signal: corta.signal });
      corta.abort();
    }
    if (!ehVideo(r)) return;
    // arquivo trocado com o mesmo nome: a marca muda, e ninguém fica com a versão antiga guardada
    const marca = r.headers.get("etag") || r.headers.get("last-modified") || "";
    window.VIDEO_LINKS[id] = url + (marca ? `?v=${curto(marca)}` : "");
  }
  const desiste = new AbortController();
  const prazo = setTimeout(() => desiste.abort(), 8000);
  Promise.allSettled(ids.map((id) => confere(id, desiste.signal))).then(() => {
    clearTimeout(prazo);
    window.DOC_EM_BREVE = !window.VIDEO_LINKS.documentario;
    const s = document.createElement("script");
    s.src = "app.js?v=__VERSAO__";
    document.body.append(s);
  });
})();
