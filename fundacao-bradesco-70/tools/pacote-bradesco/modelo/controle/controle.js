// Controle dos filmes: diz qual vídeo toca em cada filme do mapa e quais já estão no site.
// Lê e escreve um único arquivo, dados/videos.json. A lista de filmes vem de data.js (a mesma do mapa).
(() => {
  "use strict";
  const BASE = new URL("../", location.href); // raiz do site
  const ARQUIVO = new URL("dados/videos.json", BASE);
  const GRAVAR = String((window.CONTROLE || {}).gravarEm || "").trim();
  const RASCUNHO = "fb-controle-rascunho:" + BASE.pathname;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // ── filmes, agrupados como no mapa ──
  const visitas = Object.fromEntries(window.ESCOLAS.filter((e) => e.visita).map((e) => [e.id, e]));
  const GRUPOS = [{ nome: "Documentário e trailer", filmes: [window.DOCUMENTARIO.filme, window.DOCUMENTARIO.trailer].map((v) => ({ ...v, nome: v.titulo })) }];
  const pilulas = (f) => f.pilulas.map((p, i) => ({ ...p, nome: `Pílula ${i + 1}` }));
  window.FOTOGRAFOS.filter((f) => visitas[f.visita]).forEach((f) => {
    const e = visitas[f.visita];
    GRUPOS.push({ nome: e.cidade, sub: f.nome, filmes: [{ ...e.visita, nome: "Visita" }, ...pilulas(f)] });
  });
  window.FOTOGRAFOS.filter((f) => !visitas[f.visita]).forEach((f) => GRUPOS.push({ nome: f.nome, filmes: pilulas(f) }));
  const FILMES = GRUPOS.flatMap((g) => g.filmes.map((f) => ({ ...f, grupo: g })));
  const porId = Object.fromEntries(FILMES.map((f) => [f.id, f]));
  const sugestao = (id) => `videos/${id}.mp4`;

  // ── estado ──
  let servidor = { atualizado: "", filmes: {} }; // o que está publicado
  let atual = {}; // o que está na tela
  let filtro = "", busca = "";
  const achado = {}; // id -> { video, estado: "sim" | "nao" | "vendo", mb }
  const limpo = (f) => ({ video: typeof f?.video === "string" ? f.video : "", noSite: f?.noSite === true });
  const completa = (filmes) => Object.fromEntries(FILMES.map((f) => [f.id, limpo(filmes?.[f.id])]));
  const igual = (a, b) => a.video === b.video && a.noSite === b.noSite;
  const mudados = () => FILMES.filter((f) => !igual(atual[f.id], servidor.filmes[f.id])).map((f) => f.id);

  // ── endereço do vídeo: um arquivo da pasta videos/ ou um endereço https que leve direto ao arquivo ──
  function arruma(v) {
    v = String(v || "").trim().replace(/^["']|["']$/g, "");
    if (!v) return "";
    if (/^https?:\/\//i.test(v)) { try { const u = new URL(v); if (u.origin === BASE.origin && u.pathname.startsWith(BASE.pathname)) return decodeURI(u.pathname.slice(BASE.pathname.length)) + u.search; } catch {} return v; }
    v = v.replace(/\\/g, "/").replace(/^\.?\//, "");
    return v.includes("/") ? v : "videos/" + v;
  }
  function problema(v) {
    if (!v) return "";
    if (/^[a-z]:/i.test(v) || /^file:/i.test(v)) return "Esse é um caminho do seu computador. Envie o arquivo para a pasta videos e escreva só o nome dele.";
    if (/^https?:\/\/([\w-]+\.)*(youtube\.com|youtu\.be|vimeo\.com)\//i.test(v)) return "Esse endereço abre uma página. O site precisa do endereço do arquivo do vídeo (.mp4).";
    if (/^http:\/\//i.test(v)) return "Use um endereço que comece com https://";
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https:\/\//i.test(v)) return "Use o nome de um arquivo ou um endereço https://";
    return "";
  }
  const completo = (v) => new URL(v, BASE).href;

  // o arquivo existe mesmo? (no próprio servidor, pergunta por ele; fora, tenta abrir o começo do vídeo)
  async function confere(id) {
    const video = atual[id].video || sugestao(id), marca = (achado[id] = { video, estado: "vendo" });
    if (problema(video)) { marca.estado = "nao"; return; }
    const url = completo(video);
    if (new URL(url).origin === location.origin) {
      try {
        const r = await fetch(url, { method: "HEAD", cache: "no-cache" });
        if (r.status === 405 || r.status === 501) marca.estado = await abre(url);
        else {
          marca.estado = r.ok && !/text\/html/i.test(r.headers.get("content-type") || "") ? "sim" : "nao";
          marca.mb = (+r.headers.get("content-length") || 0) / 1e6;
        }
      } catch { marca.estado = "nao"; }
    } else marca.estado = await abre(url);
    if (achado[id] === marca) pintaArquivo(id);
  }
  const abre = (url) => new Promise((ok) => {
    const v = document.createElement("video"); v.preload = "metadata"; v.muted = true;
    const fim = (r) => { clearTimeout(t); v.removeAttribute("src"); v.load(); ok(r); };
    const t = setTimeout(() => fim("nao"), 15000);
    v.onloadedmetadata = () => fim("sim"); v.onerror = () => fim("nao"); v.src = url;
  });

  // ── tela ──
  function linha(f) {
    const a = atual[f.id];
    return `<li class="filme" data-id="${f.id}">
      <div class="nome"><b>${esc(f.nome)}</b><small>${esc(f.duracao)}</small></div>
      <div class="campo">
        <input type="text" id="v-${f.id}" value="${esc(a.video)}" placeholder="${sugestao(f.id)}" spellcheck="false" autocomplete="off" aria-label="Vídeo de ${esc(f.titulo)}" aria-describedby="s-${f.id}" title="Nome do arquivo na pasta videos">
        <span class="sit" id="s-${f.id}"></span>
      </div>
      <button class="bt testar" type="button" data-testar>Testar</button>
      <button class="chave" type="button" role="switch" aria-checked="${a.noSite}" aria-label="${esc(f.titulo)} no site" data-chave><i></i><span></span></button>
    </li>`;
  }
  function desenha() {
    const q = busca.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const bate = (f, g) => (!q || `${g.nome} ${g.sub || ""} ${f.titulo}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(q))
      && (!filtro || (filtro === "no") === atual[f.id].noSite);
    $("#lista").innerHTML = GRUPOS.map((g) => {
      const L = g.filmes.filter((f) => bate(f, g));
      return L.length ? `<section><h2>${esc(g.nome)}${g.sub ? `<small>${esc(g.sub)}</small>` : ""}</h2><ul>${L.map(linha).join("")}</ul></section>` : "";
    }).join("") || `<p class="vazio">Nenhum filme encontrado.</p>`;
    FILMES.forEach((f) => pinta(f.id));
    resumo();
  }
  const li = (id) => document.querySelector(`.filme[data-id="${id}"]`);
  function pinta(id) {
    const el = li(id); if (!el) return;
    const a = atual[id], c = el.querySelector("[data-chave]");
    el.classList.toggle("mudou", !igual(a, servidor.filmes[id]));
    c.setAttribute("aria-checked", String(a.noSite)); c.querySelector("span").textContent = a.noSite ? "No site" : "Em breve";
    pintaArquivo(id);
  }
  function pintaArquivo(id) {
    const el = li(id), a = atual[id], x = achado[id], erro = problema(a.video);
    botaoTodos(); if (!el) return;
    const s = el.querySelector(".sit"), ok = x?.estado === "sim" && x.video === (a.video || sugestao(id));
    let txt = "", cls = "";
    if (erro) [txt, cls] = [erro, "ruim"];
    else if (x?.estado === "vendo" && a.video) txt = "Procurando o arquivo…";
    else if (ok) [txt, cls] = [`Arquivo encontrado${x.mb >= 1 ? ` · ${Math.round(x.mb)} MB` : ""}`, "bom"];
    else if (a.video) [txt, cls] = ["Arquivo não encontrado", "ruim"];
    s.textContent = txt; s.className = "sit " + cls;
    el.querySelector("[data-testar]").disabled = !ok;
  }
  const prontos = () => FILMES.filter((f) => !atual[f.id].noSite && achado[f.id]?.estado === "sim" && achado[f.id].video === (atual[f.id].video || sugestao(f.id)));
  function botaoTodos() {
    const n = prontos().length, b = $("#todos");
    b.hidden = n < 2; b.textContent = `Pôr no site os ${n} encontrados`;
  }
  function resumo() {
    const n = FILMES.filter((f) => servidor.filmes[f.id].noSite && servidor.filmes[f.id].video).length, m = mudados().length;
    const d = servidor.atualizado && new Date(servidor.atualizado);
    $("#resumo").textContent = `${n} de ${FILMES.length} filmes no site` + (d && !isNaN(d) ? ` · publicado em ${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "");
    $("#publicar").hidden = !m; $("#mudancas").textContent = plural(m, "mudança", "mudanças");
    try { m ? localStorage.setItem(RASCUNHO, JSON.stringify({ de: servidor.atualizado, filmes: Object.fromEntries(mudados().map((id) => [id, atual[id]])) })) : localStorage.removeItem(RASCUNHO); } catch {}
  }
  function aviso(t) { const a = $("#aviso"); a.textContent = t || ""; a.hidden = !t; }

  function liga(id, sim) {
    const a = atual[id];
    if (sim && !a.video) a.video = sugestao(id); // o nome padrão passa a valer
    a.noSite = sim;
    const i = $(`#v-${CSS.escape(id)}`); if (i) i.value = a.video;
    pinta(id);
  }
  $("#lista").addEventListener("click", (e) => {
    const el = e.target.closest(".filme"); if (!el) return; const id = el.dataset.id;
    if (e.target.closest("[data-chave]")) { liga(id, !atual[id].noSite); resumo(); }
    if (e.target.closest("[data-testar]")) {
      const f = porId[id];
      window.FBPlayer.open([{ titulo: f.titulo, kicker: "Teste", duracao: f.duracao, url: completo(atual[id].video || sugestao(id)) }], 0);
    }
  });
  $("#lista").addEventListener("change", (e) => {
    const el = e.target.closest(".filme"); if (!el || !e.target.matches(".campo input")) return; const id = el.dataset.id;
    const v = arruma(e.target.value); e.target.value = v; atual[id].video = v;
    if (!v) atual[id].noSite = false; // sem vídeo, volta para "Em breve"
    confere(id); pinta(id); resumo();
  });
  $("#lista").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches(".campo input")) e.target.blur(); });
  $("#busca").addEventListener("input", (e) => { busca = e.target.value; desenha(); });
  $(".seg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-filtro]"); if (!b) return; filtro = b.dataset.filtro;
    document.querySelectorAll("[data-filtro]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); desenha();
  });
  $("#todos").addEventListener("click", () => { prontos().forEach((f) => liga(f.id, true)); desenha(); });
  $("#desfazer").addEventListener("click", () => { atual = completa(servidor.filmes); desenha(); FILMES.forEach((f) => confere(f.id)); });
  addEventListener("beforeunload", (e) => { if (mudados().length) e.preventDefault(); });

  // ── publicar ──
  const janela = $("#janela");
  function abreJanela(titulo, corpo, botoes) {
    $("#j-titulo").textContent = titulo; $("#j-corpo").innerHTML = corpo;
    $("#j-pe").replaceChildren(...botoes.map(([rot, fn, cls]) => { const b = document.createElement("button"); b.type = "button"; b.className = cls || "bt"; b.textContent = rot; b.addEventListener("click", () => fn(b)); return b; }));
    if (!janela.open) janela.showModal();
    $("#j-pe .principal")?.focus();
  }
  janela.addEventListener("click", (e) => { if (e.target === janela) janela.close(); });

  async function leServidor() {
    const r = await fetch(ARQUIVO, { cache: "no-store" });
    if (r.status === 404) return { atualizado: "", filmes: completa({}), falta: true };
    if (!r.ok) throw new Error(`o servidor respondeu ${r.status}`);
    let d; try { d = JSON.parse(await r.text()); } catch { throw Object.assign(new Error("o arquivo está com erro"), { invalido: true }); }
    return { atualizado: String(d?.atualizado || ""), filmes: completa(d?.filmes) };
  }
  const texto = (d) => JSON.stringify({ atualizado: d.atualizado, filmes: d.filmes }, null, 2) + "\n";

  $("#bt-publicar").addEventListener("click", async () => {
    const ids = mudados(), meus = Object.fromEntries(ids.map((id) => [id, { ...atual[id] }]));
    const ruins = ids.filter((id) => meus[id].noSite && problema(meus[id].video));
    if (ruins.length) return abreJanela("Falta corrigir", lista(ruins, (id) => problema(meus[id].video)), [["Voltar", () => janela.close(), "principal"]]);
    // parte sempre do que está no servidor agora: quem publicou antes não perde nada
    let fresco; try { fresco = await leServidor(); } catch (e) {
      if (!e.invalido) return falha("Não consegui ler o arquivo atual", e);
      fresco = { filmes: completa({}) }; // arquivo estragado: recomeça a lista, como o aviso da página diz
    }
    const choque = ids.filter((id) => !igual(fresco.filmes[id], servidor.filmes[id]) && !igual(fresco.filmes[id], meus[id]));
    const novo = { atualizado: new Date().toISOString(), filmes: { ...fresco.filmes, ...meus } };
    const sem = ids.filter((id) => meus[id].noSite && achado[id]?.estado !== "sim");
    const corpo = lista(ids, (id) => (meus[id].noSite ? `No site · ${meus[id].video}` : "Em breve"), (id) => sem.includes(id) || choque.includes(id))
      + (sem.length ? `<p class="j-nota">${plural(sem.length, "vídeo não foi encontrado", "vídeos não foram encontrados")} na pasta. No site, ${sem.length === 1 ? "ele não vai tocar" : "eles não vão tocar"}.</p>` : "")
      + (choque.length ? `<p class="j-nota">Outra pessoa mudou ${plural(choque.length, "destes filmes", "destes filmes")} depois que você abriu esta página. Se continuar, vale a sua mudança.</p>` : "");
    const voltar = ["Voltar", () => janela.close()];
    if (GRAVAR) abreJanela("Publicar no site?", corpo, [voltar, ["Publicar", (b) => grava(novo, b), "principal"]]);
    else abreJanela("Publicar no site", corpo + `<ol class="j-passos"><li>Baixe o arquivo <b>videos.json</b>.</li><li>Coloque-o na pasta <b>dados</b> do site, no lugar do atual.</li><li>Volte aqui e clique em <b>Conferir</b>.</li></ol>`,
      [voltar, ["Baixar videos.json", () => baixa(novo), "principal"], ["Conferir", (b) => conferePublicado(novo, b)]]);
  });
  const lista = (ids, det, ruim) => `<ul class="j-lista">${ids.map((id) => `<li${ruim?.(id) ? ' class="ruim"' : ""}><b>${esc((porId[id].grupo === GRUPOS[0] ? "" : porId[id].grupo.nome + " · ") + porId[id].nome)}</b><span>${esc(det(id))}</span></li>`).join("")}</ul>`;
  const falha = (t, e) => abreJanela(t, `<p class="j-nota">${esc(e.message || e)}. Suas mudanças continuam guardadas aqui.</p>`, [["Fechar", () => janela.close(), "principal"]]);

  function baixa(d) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto(d)], { type: "application/json" })); a.download = "videos.json";
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const mesmo = (a, b) => FILMES.every((f) => igual(a.filmes[f.id], b.filmes[f.id]));
  async function conferePublicado(d, b) {
    b.disabled = true;
    try {
      const s = await leServidor();
      if (mesmo(s, d)) return publicado(s);
      $("#j-corpo .j-conf")?.remove();
      $("#j-corpo").insertAdjacentHTML("beforeend", `<p class="j-nota j-conf" role="alert">O servidor ainda está com o arquivo anterior. Confira se o videos.json foi para a pasta dados com esse nome exato.</p>`);
    } catch (e) { return falha("Não consegui conferir", e); } finally { b.disabled = false; }
  }
  async function grava(d, b) {
    b.disabled = true; b.textContent = "Publicando…";
    try {
      const r = await fetch(new URL(GRAVAR, location.href), { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: texto(d) });
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "Sem permissão para publicar. Entre de novo e tente outra vez" : `O servidor respondeu ${r.status}`);
      const s = await leServidor();
      if (!mesmo(s, d)) throw new Error("O servidor aceitou, mas o arquivo publicado não mudou");
      publicado(s);
    } catch (e) { falha("Não foi publicado", e); }
  }
  function publicado(s) {
    servidor = s; atual = completa(s.filmes); desenha(); aviso("");
    abreJanela("Está no site", `<p>As mudanças já valem para quem abrir o site agora.</p>`, [["Fechar", () => janela.close(), "principal"]]);
  }

  // ── início ──
  (async () => {
    servidor.filmes = completa({}); atual = completa({});
    try {
      servidor = await leServidor();
      if (servidor.falta) aviso("O arquivo dados/videos.json ainda não existe. Ele será criado na primeira publicação.");
    } catch (e) { aviso(`Não consegui ler dados/videos.json: ${e.message}.${e.invalido ? " Volte à cópia anterior. Se publicar agora, a lista recomeça do zero." : ""}`); }
    atual = completa(servidor.filmes);
    try { // mudanças não publicadas da última vez
      const r = JSON.parse(localStorage.getItem(RASCUNHO) || "null");
      if (r) Object.entries(r.filmes || {}).forEach(([id, f]) => { if (porId[id]) atual[id] = limpo(f); });
    } catch {}
    desenha();
    for (let i = 0; i < FILMES.length; i += 6) await Promise.all(FILMES.slice(i, i + 6).map((f) => confere(f.id))); // de 6 em 6
  })();
})();
