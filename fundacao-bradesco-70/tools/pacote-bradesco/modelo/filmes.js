// Liga o mapa aos vídeos: lê dados/videos.json (o arquivo que a página de controle edita) e abre o site.
// Filme com "noSite": true e um vídeo preenchido toca; qualquer outro aparece como "Em breve".
// Se o arquivo faltar ou estiver com erro, o site abre normalmente, com todos os filmes em "Em breve".
(() => {
  "use strict";
  window.VIDEO_LINKS = {};
  window.DOC_EM_BREVE = true;
  // só aceita arquivo deste servidor ou endereço https
  const endereco = (v) => {
    try {
      const u = new URL(String(v || "").trim(), document.baseURI);
      return v && (u.origin === location.origin || u.protocol === "https:") ? u.href : "";
    } catch { return ""; }
  };
  const abreSite = () => {
    const s = document.createElement("script");
    s.src = "app.js?v=__VERSAO__";
    document.body.append(s);
  };
  const desiste = new AbortController();
  const prazo = setTimeout(() => desiste.abort(), 12000);
  fetch("dados/videos.json", { cache: "no-cache", signal: desiste.signal })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
    .then((d) => {
      Object.entries((d && d.filmes) || {}).forEach(([id, f]) => {
        const url = f && f.noSite === true ? endereco(f.video) : "";
        if (url) window.VIDEO_LINKS[id] = url;
      });
      // avatar trocado pelo controle (uma imagem pequena, guardada no próprio arquivo)
      window.FOTOGRAFOS.forEach((f) => {
        const foto = ((d && d.fotografos) || {})[f.id];
        if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(foto || "")) f.retrato = foto;
      });
      window.DOC_EM_BREVE = !window.VIDEO_LINKS.documentario;
    })
    .catch((e) => console.warn("dados/videos.json não pôde ser lido:", e.message))
    .finally(() => { clearTimeout(prazo); abreSite(); });
})();
