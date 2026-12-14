// Controle dos filmes: diz qual vídeo toca em cada filme do mapa, quais já estão no site e o avatar dos fotógrafos.
// Lê e escreve um único arquivo, dados/videos.json. A lista de filmes vem de data.js (a mesma do mapa).
(() => {
  "use strict";
  const BASE = new URL("../", location.href); // raiz do site
  const ARQUIVO = new URL("dados/videos.json", BASE);
  const GRAVAR = new URL(String((window.CONTROLE || {}).gravarEm || "gravar/").trim().replace(/\/*$/, "/"), location.href); // por onde se grava (LEIA-ME, item 5)
  let direto = false; // o servidor aceita gravar? (conferido ao abrir)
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
  let servidor = { atualizado: "", filmes: {}, fotografos: {} }; // o que está publicado
  let atual = {}; // o que está na tela
  let fotos = {}; // avatares trocados: fotógrafo -> imagem; sem nada, vale a original do site
  const FOTOGRAFOS = window.FOTOGRAFOS;
  const limpaFotos = (o) => Object.fromEntries(FOTOGRAFOS.filter((f) => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o?.[f.id] || "")).map((f) => [f.id, o[f.id]]));
  const fotosMudadas = () => FOTOGRAFOS.filter((f) => (fotos[f.id] || "") !== (servidor.fotografos[f.id] || "")).map((f) => f.id);
  const total = () => mudados().length + fotosMudadas().length;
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
      <button class="bt enviar" type="button" data-enviar title="Enviar o arquivo do vídeo">Upload</button>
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
    desenhaFotos();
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
    const e = envio[id], s = el.querySelector(".sit"), up = el.querySelector("[data-enviar]");
    el.classList.toggle("enviando", !!e && !e.erro); up.textContent = e && !e.erro ? "Cancelar" : "Upload";
    const ok = x?.estado === "sim" && x.video === (a.video || sugestao(id));
    let txt = "", cls = "";
    if (e) {
      [txt, cls] = [e.erro || e.texto, e.erro ? "ruim" : "indo"];
      s.style.setProperty("--p", `${e.pct || 0}%`);
    } else if (erro) [txt, cls] = [erro, "ruim"];
    else if (x?.estado === "vendo" && a.video) txt = "Procurando o arquivo…";
    else if (ok) [txt, cls] = [`Arquivo encontrado${x.mb >= 1 ? ` · ${tamanho(x.mb * 1e6)}` : ""}`, "bom"];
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
    const n = FILMES.filter((f) => servidor.filmes[f.id].noSite && servidor.filmes[f.id].video).length, m = total();
    const d = servidor.atualizado && new Date(servidor.atualizado);
    $("#resumo").textContent = `${n} de ${FILMES.length} filmes no site` + (d && !isNaN(d) ? ` · publicado em ${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "");
    $("#publicar").hidden = !m; $("#mudancas").textContent = plural(m, "mudança", "mudanças");
    try { m ? localStorage.setItem(RASCUNHO, JSON.stringify({ de: servidor.atualizado, filmes: Object.fromEntries(mudados().map((id) => [id, atual[id]])), fotografos: Object.fromEntries(fotosMudadas().map((id) => [id, fotos[id] || ""])) })) : localStorage.removeItem(RASCUNHO); } catch {}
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
    if (e.target.closest("[data-enviar]")) envio[id] && !envio[id].erro ? cancela(id) : pede(id);
    if (e.target.closest("[data-testar]")) {
      const f = porId[id];
      window.FBPlayer.open([{ titulo: f.titulo, kicker: "Teste", duracao: f.duracao, url: completo(atual[id].video || sugestao(id)) }], 0);
    }
  });
  $("#lista").addEventListener("change", (e) => {
    const el = e.target.closest(".filme"); if (!el || !e.target.matches(".campo input")) return; const id = el.dataset.id;
    const v = arruma(e.target.value); e.target.value = v; atual[id].video = v;
    if (envio[id]?.erro) delete envio[id];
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
  $("#desfazer").addEventListener("click", () => { atual = completa(servidor.filmes); fotos = { ...servidor.fotografos }; desenha(); FILMES.forEach((f) => confere(f.id)); });
  addEventListener("beforeunload", (e) => { if (document.body.classList.contains("pronta") && (total() || enviando)) e.preventDefault(); });

  // ── upload: grava o arquivo em videos/, sempre com um nome livre (não apaga o que está no ar) ──
  const envio = {}; // id -> { texto, pct } enquanto envia, { erro } se falhou
  const fila = []; let enviando = null;
  const seletor = document.createElement("input"); seletor.type = "file"; seletor.accept = ".mp4,video/mp4"; let paraQuem = "";
  seletor.addEventListener("change", () => { const f = seletor.files[0]; seletor.value = ""; if (f) recebe(paraQuem, f); });
  const tamanho = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace(".", ",")} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
  function pede(id) { if (!direto) return semEnvio(id); paraQuem = id; seletor.click(); }
  const semEnvio = (id) => abreJanela("O upload ainda não foi ligado", `<p>Falta liberar a gravação no servidor, como explica o item 5 do LEIA-ME.</p><p>Enquanto isso, o arquivo pode ir direto para a pasta <b>videos</b>, com o nome <b>${id}.mp4</b>.</p>`, [["Fechar", () => janela.close(), "principal"]]);

  // arrastar o arquivo até a linha do filme
  const alvo = (e) => (e.dataTransfer?.types || []).includes("Files") && e.target.closest?.(".filme");
  const realca = (el) => document.querySelectorAll(".filme.alvo").forEach((x) => x !== el && x.classList.remove("alvo")) || el?.classList.add("alvo");
  addEventListener("dragover", (e) => { if (!(e.dataTransfer?.types || []).includes("Files")) return; e.preventDefault(); const el = alvo(e); e.dataTransfer.dropEffect = el ? "copy" : "none"; realca(el); });
  addEventListener("dragleave", (e) => { if (!e.relatedTarget) realca(null); });
  addEventListener("drop", (e) => {
    if (!(e.dataTransfer?.types || []).includes("Files")) return; e.preventDefault(); const el = alvo(e); realca(null); if (!el) return;
    const id = el.dataset.id; if (!direto) return semEnvio(id);
    if (envio[id] && !envio[id].erro) return; // já está enviando este
    if (e.dataTransfer.files.length > 1) return recusa(id, "Solte um arquivo de cada vez.");
    recebe(id, e.dataTransfer.files[0]);
  });
  function recusa(id, erro) { envio[id] = { erro }; pintaArquivo(id); }

  // lê o começo do arquivo, no próprio computador, para avisar antes de um envio longo
  async function examina(file) {
    if (!/\.mp4$/i.test(file.name)) return { erro: "O vídeo precisa ser um arquivo .mp4." };
    let pos = 0, moov = -1, mdat = -1, codec = "";
    for (let i = 0; i < 60 && pos + 8 <= file.size; i++) {
      const d = new DataView(await file.slice(pos, pos + 16).arrayBuffer());
      let n = d.getUint32(0); const tipo = String.fromCharCode(d.getUint8(4), d.getUint8(5), d.getUint8(6), d.getUint8(7));
      if (n === 1 && d.byteLength >= 16) n = Number(d.getBigUint64(8)); else if (n === 0) n = file.size - pos;
      if (tipo === "mdat" && mdat < 0) mdat = pos;
      if (tipo === "moov") { moov = pos; codec = (new TextDecoder("latin1").decode(await file.slice(pos, pos + Math.min(n, 3e7)).arrayBuffer()).match(/avc1|avc3|hvc1|hev1|ap4h|apch|apcn|av01/) || [])[0] || ""; }
      if (n < 8) break; pos += n;
    }
    if (moov < 0) return { erro: "O arquivo está incompleto ou não é um vídeo MP4." };
    const url = URL.createObjectURL(file), v = document.createElement("video"); v.preload = "metadata"; v.muted = true;
    const dur = await new Promise((ok) => { const t = setTimeout(() => ok(0), 10000); v.onloadedmetadata = () => { clearTimeout(t); ok(v.videoWidth ? v.duration : 0); }; v.onerror = () => { clearTimeout(t); ok(0); }; v.src = url; });
    v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url);
    const avisos = [];
    if (/^ap/.test(codec) || (!dur && !/^h/.test(codec))) return { erro: "O navegador não toca este arquivo. Exporte em MP4, com H.264 e AAC." };
    if (/^h/.test(codec)) avisos.push("Está em H.265 (HEVC), que não toca em todos os navegadores. O indicado é H.264.");
    if (dur && file.size * 8 / dur > 2e7) avisos.push(`É pesado para a internet: ${tamanho(file.size)} para ${dur < 90 ? `${Math.round(dur)} segundos` : `${Math.round(dur / 60)} minutos`}. Pode travar em conexões comuns.`);
    if (mdat >= 0 && moov > mdat) avisos.push("Não foi exportado para a internet (“fast start”), então demora mais para começar.");
    return { avisos };
  }
  async function recebe(id, file) {
    envio[id] = { texto: "Conferindo o arquivo…" }; const meu = envio[id]; pintaArquivo(id);
    let x; try { x = await examina(file); } catch { x = { erro: "Não consegui ler este arquivo." }; }
    if (envio[id] !== meu) return; // cancelado
    if (x.erro) return recusa(id, x.erro);
    const vai = () => { envio[id] = { texto: "Na fila" }; fila.push({ id, file }); pintaArquivo(id); proximo(); };
    if (!x.avisos.length) return vai();
    let ok = false;
    janela.addEventListener("close", () => { if (!ok) { delete envio[id]; pintaArquivo(id); } }, { once: true });
    abreJanela("Enviar mesmo assim?", `<p><b>${esc(file.name)}</b></p><ul class="j-avisos">${x.avisos.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>`,
      [["Enviar assim", () => { ok = true; janela.close(); vai(); }], ["Escolher outro", () => { janela.close(); pede(id); }, "principal"]]);
  }
  function cancela(id) {
    const i = fila.findIndex((f) => f.id === id); if (i >= 0) fila.splice(i, 1);
    if (enviando?.id === id) { enviando.parou = true; enviando.xhr?.abort(); }
    delete envio[id]; pintaArquivo(id);
  }
  async function nomeLivre(id) {
    for (let n = 1; n < 100; n++) {
      const nome = n === 1 ? `${id}.mp4` : `${id}-v${n}.mp4`;
      const r = await fetch(new URL("videos/" + nome, BASE), { method: "HEAD", cache: "no-store" });
      if (r.status === 404 || (r.ok && /text\/html/i.test(r.headers.get("content-type") || ""))) return nome;
      if (!r.ok) throw new Error(`O servidor respondeu ${r.status} ao procurar o arquivo.`);
    }
    throw new Error("Há versões demais deste filme na pasta videos.");
  }
  const porque = (n) => ({ 401: "Sem permissão. Entre de novo e tente outra vez.", 403: "Sem permissão para enviar.", 404: "O servidor não aceitou o envio (404).", 405: "O servidor não aceita envio (405).", 413: "O arquivo passa do limite do servidor.", 507: "Acabou o espaço no servidor." }[n] || `O servidor respondeu ${n}.`);
  const restante = (s) => (s < 60 ? "menos de 1 min" : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`);
  async function proximo() {
    if (enviando || !fila.length) return;
    const e = (enviando = fila.shift()), { id, file } = e, inicio = Date.now();
    const diz = (texto, pct) => { if (!e.parou) { envio[id] = { texto, pct }; pintaArquivo(id); } };
    try {
      diz(`Enviando ${tamanho(file.size)}`, 0);
      const nome = await nomeLivre(id); if (e.parou) return;
      const status = await new Promise((ok, no) => {
        const x = (e.xhr = new XMLHttpRequest()); x.open("PUT", new URL("videos/" + nome, GRAVAR)); x.setRequestHeader("Content-Type", "video/mp4");
        x.upload.onprogress = (p) => {
          const f = p.loaded / file.size, s = (Date.now() - inicio) / 1000;
          diz(f >= 1 ? "Guardando no servidor…" : `Enviando ${tamanho(file.size)} · ${Math.floor(f * 100)}%${s > 4 && f > .01 ? ` · ${restante(s / f - s)}` : ""}`, f * 100);
        };
        x.onload = () => ok(x.status); x.onerror = () => no(new Error("A conexão caiu. Tente de novo.")); x.onabort = () => no(new Error("")); x.send(file);
      });
      if (e.parou) return;
      if (status < 200 || status > 299) throw new Error(porque(status));
      // só vale se o arquivo inteiro estiver mesmo na pasta
      const r = await fetch(new URL("videos/" + nome, BASE), { method: "HEAD", cache: "no-store" }), n = r.headers.get("content-length");
      if (!r.ok || (n !== null && !r.headers.get("content-encoding") && +n !== file.size)) throw new Error("O arquivo não chegou inteiro. Tente de novo.");
      if (e.parou) return;
      delete envio[id];
      atual[id].video = "videos/" + nome; achado[id] = { video: atual[id].video, estado: "sim", mb: file.size / 1e6 };
      const i = $(`#v-${CSS.escape(id)}`); if (i) i.value = atual[id].video;
      pinta(id); resumo();
    } catch (x) { if (!e.parou) recusa(id, x instanceof TypeError ? "A conexão caiu. Tente de novo." : x.message); } finally { enviando = null; proximo(); }
  }

  // ── fotógrafos: o avatar que aparece no mapa ──
  const nomeFoto = (id) => FOTOGRAFOS.find((f) => f.id === id).nome;
  const imagem = (id) => fotos[id] || `../assets/capas/${id}-thumb.jpg`;
  function desenhaFotos() {
    $("#fotografos").innerHTML = FOTOGRAFOS.map((f) => `<li class="avatar${fotosMudadas().includes(f.id) ? " mudou" : ""}" data-foto="${f.id}" style="--c:${f.cor}">
      <button type="button" class="av-foto" data-trocar aria-label="Trocar o avatar de ${esc(f.nome)}"><img src="${imagem(f.id)}" alt=""></button>
      <b>${esc(f.nome)}</b>
      <button type="button" class="bt" data-trocar>Trocar</button>
      ${fotos[f.id] ? `<button type="button" class="av-volta" data-original>Voltar ao original</button>` : ""}
    </li>`).join("");
  }
  document.querySelector(".abas").addEventListener("click", (e) => {
    const b = e.target.closest("[data-aba]"); if (!b) return; const f = b.dataset.aba === "fotografos";
    document.querySelectorAll("[data-aba]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("#fotografos").hidden = !f; $("#lista").hidden = f; $(".barra").hidden = f;
  });
  const seletorFoto = document.createElement("input"); seletorFoto.type = "file"; seletorFoto.accept = "image/jpeg,image/png,image/webp"; let fotoDe = "";
  seletorFoto.addEventListener("change", () => { const a = seletorFoto.files[0]; seletorFoto.value = ""; if (a) recorta(fotoDe, a); });
  $("#fotografos").addEventListener("click", (e) => {
    const el = e.target.closest("[data-foto]"); if (!el) return; const id = el.dataset.foto;
    if (e.target.closest("[data-trocar]")) { fotoDe = id; seletorFoto.click(); }
    if (e.target.closest("[data-original]")) { delete fotos[id]; desenhaFotos(); resumo(); }
  });
  // recorte: arrastar para posicionar, barra (ou roda do mouse) para aproximar
  async function recorta(id, arquivo) {
    const erro = (t) => abreJanela("Essa foto não serve", `<p>${t}</p>`, [["Escolher outra", () => { janela.close(); fotoDe = id; seletorFoto.click(); }, "principal"]]);
    let bmp; try { bmp = await createImageBitmap(arquivo); } catch { return erro("Use uma imagem JPG, PNG ou WebP."); }
    const menor = Math.min(bmp.width, bmp.height);
    if (menor < 160) return erro("Ela é pequena demais. O lado menor precisa ter pelo menos 160 pixels.");
    let z = 1, x = bmp.width / 2, y = Math.min(bmp.height / 2, menor / 2 + (bmp.height - menor) * .35); // retrato em pé: começa mais perto do rosto
    const pinta = (ctx, n) => {
      const l = menor / z; x = Math.min(bmp.width - l / 2, Math.max(l / 2, x)); y = Math.min(bmp.height - l / 2, Math.max(l / 2, y));
      ctx.imageSmoothingQuality = "high"; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, n, n); ctx.drawImage(bmp, x - l / 2, y - l / 2, l, l, 0, 0, n, n);
    };
    const usar = () => {
      const c = document.createElement("canvas"); c.width = c.height = 240; pinta(c.getContext("2d"), 240);
      fotos[id] = c.toDataURL("image/jpeg", .84); bmp.close(); janela.close(); desenhaFotos(); resumo();
    };
    abreJanela(nomeFoto(id), `<div class="recorte" style="--c:${FOTOGRAFOS.find((f) => f.id === id).cor}"><canvas width="560" height="560" tabindex="0" aria-label="Arraste para posicionar a foto"></canvas>
      <input type="range" min="1" max="4" step="0.01" value="1" aria-label="Aproximar" title="Aproximar"></div>`, [["Cancelar", () => janela.close()], ["Usar esta foto", usar, "principal"]]);
    const tela = $(".recorte canvas"), ctx = tela.getContext("2d"), barra = $(".recorte input"), vai = () => pinta(ctx, 560); let pega = null;
    const anda = (dx, dy) => { const k = menor / z / tela.clientWidth; x -= dx * k; y -= dy * k; vai(); };
    tela.addEventListener("pointerdown", (e) => { pega = [e.clientX, e.clientY]; tela.setPointerCapture(e.pointerId); });
    tela.addEventListener("pointermove", (e) => { if (!pega) return; anda(e.clientX - pega[0], e.clientY - pega[1]); pega = [e.clientX, e.clientY]; });
    ["pointerup", "pointercancel"].forEach((n) => tela.addEventListener(n, () => (pega = null)));
    tela.addEventListener("keydown", (e) => { const d = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]; if (d) { e.preventDefault(); anda(...d); } });
    tela.addEventListener("wheel", (e) => { e.preventDefault(); z = Math.min(4, Math.max(1, z * Math.exp(-e.deltaY / 400))); barra.value = z; vai(); }, { passive: false });
    barra.addEventListener("input", () => { z = +barra.value; vai(); });
    vai();
  }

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
    if (r.status === 404) return { atualizado: "", filmes: completa({}), fotografos: {}, falta: true };
    if (!r.ok) throw new Error(`o servidor respondeu ${r.status}`);
    let d; try { d = JSON.parse(await r.text()); } catch { throw Object.assign(new Error("o arquivo está com erro"), { invalido: true }); }
    return { atualizado: String(d?.atualizado || ""), filmes: completa(d?.filmes), fotografos: limpaFotos(d?.fotografos) };
  }
  const texto = (d) => JSON.stringify({ atualizado: d.atualizado, filmes: d.filmes, fotografos: d.fotografos }, null, 2) + "\n";

  $("#bt-publicar").addEventListener("click", async () => {
    const ids = mudados(), meus = Object.fromEntries(ids.map((id) => [id, { ...atual[id] }]));
    const ruins = ids.filter((id) => meus[id].noSite && problema(meus[id].video));
    if (ruins.length) return abreJanela("Falta corrigir", lista(ruins, (id) => problema(meus[id].video)), [["Voltar", () => janela.close(), "principal"]]);
    // parte sempre do que está no servidor agora: quem publicou antes não perde nada
    let fresco; try { fresco = await leServidor(); } catch (e) {
      if (!e.invalido) return falha("Não consegui ler o arquivo atual", e);
      fresco = { filmes: completa({}), fotografos: {} }; // arquivo estragado: recomeça a lista, como o aviso da página diz
    }
    const choque = ids.filter((id) => !igual(fresco.filmes[id], servidor.filmes[id]) && !igual(fresco.filmes[id], meus[id]));
    const idsFotos = fotosMudadas(), novo = { atualizado: new Date().toISOString(), filmes: { ...fresco.filmes, ...meus }, fotografos: { ...fresco.fotografos } };
    idsFotos.forEach((id) => { if (fotos[id]) novo.fotografos[id] = fotos[id]; else delete novo.fotografos[id]; });
    const sem = ids.filter((id) => meus[id].noSite && achado[id]?.estado !== "sim");
    const corpo = (ids.length ? lista(ids, (id) => (meus[id].noSite ? `No site · ${meus[id].video}` : "Em breve"), (id) => sem.includes(id) || choque.includes(id)) : "")
      + (idsFotos.length ? `<ul class="j-lista j-fotos">${idsFotos.map((id) => `<li><img src="${imagem(id)}" alt=""><div><b>${esc(nomeFoto(id))}</b><span>${fotos[id] ? "Avatar novo" : "Avatar original"}</span></div></li>`).join("")}</ul>` : "")
      + (sem.length ? `<p class="j-nota">${plural(sem.length, "vídeo não foi encontrado", "vídeos não foram encontrados")} na pasta. No site, ${sem.length === 1 ? "ele não vai tocar" : "eles não vão tocar"}.</p>` : "")
      + (choque.length ? `<p class="j-nota">Outra pessoa mudou ${plural(choque.length, "destes filmes", "destes filmes")} depois que você abriu esta página. Se continuar, vale a sua mudança.</p>` : "");
    const voltar = ["Voltar", () => janela.close()];
    if (direto) abreJanela("Publicar no site?", corpo, [voltar, ["Publicar", (b) => grava(novo, b), "principal"]]);
    else abreJanela("Publicar no site", corpo + `<ol class="j-passos"><li>Baixe o arquivo <b>videos.json</b>.</li><li>Coloque-o na pasta <b>dados</b> do site, no lugar do atual.</li><li>Volte aqui e clique em <b>Conferir</b>.</li></ol>`,
      [voltar, ["Baixar videos.json", () => baixa(novo), "principal"], ["Conferir", (b) => conferePublicado(novo, b)]]);
  });
  const lista = (ids, det, ruim) => `<ul class="j-lista">${ids.map((id) => `<li${ruim?.(id) ? ' class="ruim"' : ""}><b>${esc((porId[id].grupo === GRUPOS[0] ? "" : porId[id].grupo.nome + " · ") + porId[id].nome)}</b><span>${esc(det(id))}</span></li>`).join("")}</ul>`;
  const falha = (t, e) => abreJanela(t, `<p class="j-nota">${esc(e.message || e)}. Suas mudanças continuam guardadas aqui.</p>`, [["Fechar", () => janela.close(), "principal"]]);

  function baixa(d) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto(d)], { type: "application/json" })); a.download = "videos.json";
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  const mesmo = (a, b) => FILMES.every((f) => igual(a.filmes[f.id], b.filmes[f.id])) && FOTOGRAFOS.every((f) => (a.fotografos[f.id] || "") === (b.fotografos[f.id] || ""));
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
      const r = await fetch(new URL("dados/videos.json", GRAVAR), { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: texto(d) });
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "Sem permissão para publicar. Entre de novo e tente outra vez" : `O servidor respondeu ${r.status}`);
      const s = await leServidor();
      if (!mesmo(s, d)) throw new Error("O servidor aceitou, mas o arquivo publicado não mudou");
      publicado(s);
    } catch (e) { falha("Não foi publicado", e); }
  }
  function publicado(s) {
    servidor = s; atual = completa(s.filmes); fotos = { ...s.fotografos }; desenha(); aviso("");
    abreJanela("Está no site", `<p>As mudanças já valem para quem abrir o site agora.</p>`, [["Fechar", () => janela.close(), "principal"]]);
  }

  // pergunta pela própria página sem mandar o login: se ela vier, qualquer pessoa consegue abrir
  async function abertaAoPublico() {
    if ((window.CONTROLE || {}).protegidoPorRede === true) return false;
    try { return (await fetch(location.pathname, { credentials: "omit", cache: "no-store", redirect: "manual" })).ok; } catch { return false; }
  }

  // ── início ──
  (async () => {
    if (await abertaAoPublico()) {
      document.body.innerHTML = `<div class="trancada"><img src="../assets/selo-70-roxo.svg" alt="Fundação Bradesco 70 anos"><h1>Página trancada</h1>
        <p>Este endereço está abrindo sem login. A página só funciona depois que a equipe do servidor proteger esta pasta.</p><p>Instruções no <code>LEIA-ME</code>, item 5.</p></div>`;
      return;
    }
    document.body.classList.add("pronta");
    servidor.filmes = completa({}); atual = completa({});
    try {
      servidor = await leServidor();
      if (servidor.falta) aviso("O arquivo dados/videos.json ainda não existe. Ele será criado na primeira publicação.");
    } catch (e) { aviso(`Não consegui ler dados/videos.json: ${e.message}.${e.invalido ? " Volte à cópia anterior. Se publicar agora, a lista recomeça do zero." : ""}`); }
    try { const r = await fetch(new URL("dados/videos.json", GRAVAR), { cache: "no-store" }); direto = r.ok && !/text\/html/i.test(r.headers.get("content-type") || ""); } catch {}
    atual = completa(servidor.filmes); fotos = { ...servidor.fotografos };
    try { // mudanças não publicadas da última vez
      const r = JSON.parse(localStorage.getItem(RASCUNHO) || "null");
      if (r) Object.entries(r.filmes || {}).forEach(([id, f]) => { if (porId[id]) atual[id] = limpo(f); });
      if (r?.fotografos) Object.keys(r.fotografos).forEach((id) => { const n = limpaFotos(r.fotografos)[id]; if (n) fotos[id] = n; else if (r.fotografos[id] === "") delete fotos[id]; });
    } catch {}
    desenha();
    for (let i = 0; i < FILMES.length; i += 6) await Promise.all(FILMES.slice(i, i + 6).map((f) => confere(f.id))); // de 6 em 6
  })();
})();
