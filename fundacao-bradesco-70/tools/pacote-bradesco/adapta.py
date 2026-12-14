# Adapta as cópias de index.html, app.js, player.js, data.js e styles.css para o pacote do Bradesco:
# tira tudo que fala com serviços de fora e deixa dados/videos.json como única fonte dos vídeos.
# Se o original mudar a ponto de um trecho não ser encontrado, para com erro em vez de gerar um pacote quebrado.
import re, sys, pathlib
aqui = pathlib.Path(__file__).resolve().parent
raiz, versao = pathlib.Path(sys.argv[1]), sys.argv[2]

class Arq:
    def __init__(s, nome): s.p = raiz / nome; s.nome = nome; s.t = s.p.read_text(encoding="utf-8")
    def troca(s, de, para):
        assert s.t.count(de) == 1, (s.nome, s.t.count(de), de[:90]); s.t = s.t.replace(de, para)
    def re(s, padrao, para="", n=1):
        s.t, k = re.subn(padrao, lambda m: para, s.t, flags=re.S | re.M); assert k == n, (s.nome, k, padrao[:90])
    def salva(s): s.p.write_text(s.t, encoding="utf-8")

i = Arq("index.html")
i.re(r'\s*<a href="cronograma\.html" class="nav-crono".*?</a>(<!--.*?-->)?')
for js in ("videos", "links-planilha", "registro", "presenca", "app"):
    i.re(r'\s*<script src="%s\.js[^"]*"[^>]*></script>' % js)
i.re(r'\s*<meta property="og:url"[^>]*>')
i.troca('https://mavissimo.github.io/ai/fundacao-bradesco-70/assets/og.png', 'assets/og.png')
i.re(r'<!-- prévia ao compartilhar.*?-->', '<!-- imagem ao compartilhar: no lançamento, usar o endereço completo em og:image (ver LEIA-ME) -->')
i.troca('<!-- prévia: retirar no lançamento -->', '<!-- retirar esta linha no lançamento -->')
i.re(r'(?<=</script>)\s*</body>', '\n  <script src="filmes.js"></script> <!-- lê dados/videos.json e abre o site (app.js) -->\n</body>')
i.t = re.sub(r'((?:src|href)="[\w-]+\.(?:js|css))(?:\?v=[^"]*)?"', rf'\1?v={versao}"', i.t)
i.troca('<meta name="theme-color"', '<meta name="author" content="Têmpora studio">\n  <meta name="theme-color"')
i.salva()

a = Arq("app.js")
a.troca("const MODO_REVISAO = window.MODO_REVISAO !== false;", "const MODO_REVISAO = false;")
a.re(r'  if \(window\.SEM_VIDEOS\) \{.*?\n  \}\n')
a.re(r'  // link final \(planilha de controle.*?\n  const fonte = \(v\) => \{.*?\n  \};\n', '''  // endereço do vídeo, vindo de dados/videos.json (ver filmes.js); sem vídeo no site, o filme aparece como "Em breve"
  const fonte = (v) => {
    const url = window.VIDEO_LINKS[v.id] || "";
    return { url };
  };
''' + (aqui / "em-breve.js").read_text(encoding="utf-8") + '''  if (window.DOC_EM_BREVE) { // o documentário ainda não está no site
    document.documentElement.classList.add("doc-em-breve");
    const p = $("#doc-poster"); p.classList.add("em-breve"); p.removeAttribute("style");
    p.innerHTML = arteEmBreve("documentario", "#3E2475") + '<strong class="eb-texto">Em<br>breve</strong>';
  }
''')
a.re(r'  function playerHTML\(v, badge, cor, poster\) \{.*?\n  \}\n', '''  function playerHTML(v, badge, cor, poster) {
    if (!fonte(v).url) return emBreveHTML(v, cor || "var(--purple)");
    badge = v.badge || badge;
    return `<div class="player is-ready${poster ? " has-poster" : ""}" data-start role="button" tabindex="0" aria-label="Assistir ${esc(v.titulo)}" style="--pc:${cor || "var(--purple)"}${poster ? `;--poster:url('${poster}')` : ""}">
      <div class="player-empty">${PLAYER_DOTS}
        <span class="pe-badge">${esc(badge)} · ${esc(v.duracao)}</span>
        <span class="pe-icon is-btn" aria-hidden="true">${ICON_PLAY}</span>
        <span class="pe-title">${esc(v.titulo)}</span>
        <span class="pe-note">Toque para assistir</span>
      </div>
    </div>`;
  }
  const PONTO = '<i class="vi-ponto"></i>';
''')
a.troca('<span class="vi-icon">${ICON_PLAY}</span><span class="vi-title">${esc(v.titulo)}', '<span class="vi-icon">${fonte(v).url ? ICON_PLAY : PONTO}</span><span class="vi-title">${esc(v.titulo)}')
# índice: play só onde já há filme
a.troca('const row = (href, title, dur) =>', 'const row = (href, title, dur, filmes) =>')
a.troca('<span class="vi-icon">${ICON_PLAY}</span><span class="vi-title">${esc(title)}', '<span class="vi-icon">${filmes.some((v) => fonte(v).url) ? ICON_PLAY : PONTO}</span><span class="vi-title">${esc(title)}')
a.troca('DOCUMENTARIO.filme.duracao)}', 'DOCUMENTARIO.filme.duracao, [DOCUMENTARIO.filme])}')
a.troca('DOCUMENTARIO.trailer.duracao)}', 'DOCUMENTARIO.trailer.duracao, [DOCUMENTARIO.trailer])}')
a.troca('e.visita.duracao)).join("")}', 'e.visita.duracao, [e.visita])).join("")}')
a.troca('`${f.pilulas.length} × 1 min`)).join("")}', '`${f.pilulas.length} × 1 min`, f.pilulas)).join("")}')
a.troca('  withImage($("#doc-poster"), POSTER);', '  if (!window.DOC_EM_BREVE) withImage($("#doc-poster"), POSTER);')
a.troca(', provisorio: !fonte(v).final,', ',')
a.re(r"  // links da planilha chegaram depois.*?\n  document\.addEventListener\(\"fb:registro\".*?\n  document\.addEventListener\(\"fb:links\".*?\n")
a.troca("    const start = 0;\n", "    const start = !fonte(vids[0]).url && fonte(vids[1]).url ? 1 : 0; // sem trailer no site, abre pelo documentário\n")
a.troca(' onerror="this.remove()"', '') # nada de script embutido: a política de segurança (CSP) bloquearia
# sem minibiografia, a seção "Sobre" não aparece
a.re(r'      <h3 class="p-h">Sobre</h3>\n      <p class="p-text">\$\{esc\(f\.bio\)\}</p>\n', '      ${f.bio ? `<h3 class="p-h">Sobre</h3><p class="p-text">${esc(f.bio)}</p>` : ""}\n')
a.troca(': "Endereço a confirmar";', ': "";')
a.troca('        <div><dt>Endereço</dt><dd>${endereco}</dd></div>\n', '        ${endereco ? `<div><dt>Endereço</dt><dd>${endereco}</dd></div>` : ""}\n')
a.salva()

p = Arq("player.js")
p.re(r"// Fontes: Vimeo.*?próprio YouTube\.\n", "// Toca arquivos de vídeo (.mp4) direto no navegador, sem serviços de fora.\n")
p.re(r"  function parseVimeo\(url\) \{.*?\n  \}\n")
p.re(r"  const parseYouTube = .*?\n")
p.re(r"      if \(/\(\^\|\\\.\)dropbox.*?\n")
p.re(r"  let vimeoSdk;.*?\n  \}\);\n\n")
p.re(r"  function vimeoAdapter\(.*?(?=  // ── Interface)")
p.troca("const make = parseVimeo(url) ? vimeoAdapter : parseYouTube(url) ? youtubeAdapter : nativeAdapter;\n", "")
p.troca("state.ad = make(media, url, emit);", "state.ad = nativeAdapter(media, url, emit);")
p.re(r"// crop: .*?\n")
p.t = p.t.replace(" (como no Vimeo/YouTube)", "").replace(", provisorio }", " }")
p.troca(' + (v.provisorio ? " · versão provisória" : "")', "")
p.salva()

pc = Arq("player.css"); pc.troca("Usado no site e no cronograma.", "Player dos filmes."); pc.salva()

d = Arq("data.js")
d.re(r"// VÍDEOS: preencha.*?(?=// ESCOLAS:)", "// VÍDEOS: não ficam aqui. Cada filme tem um `id`; o vídeo dele é definido em dados/videos.json.\n")
d.troca('bio: "Minibiografia em breve.",', 'bio: "", // minibiografia: escreva aqui ou em cada fotógrafo acima; vazia, a seção "Sobre" não aparece')
d.salva()

c = Arq("styles.css")
c.re(r"/\* site só com o mapa.*?\*/", "/* enquanto o documentário não está no site, \"Explorar o mapa\" é o botão principal */")
c.t = c.t.replace(".sem-videos", ".doc-em-breve") + (aqui / "em-breve.css").read_text(encoding="utf-8") + (aqui / "logo.css").read_text(encoding="utf-8"); c.salva()

for f in raiz.rglob("*"):
    if f.suffix in (".js", ".html", ".css"):
        t = f.read_text(encoding="utf-8").replace("__VERSAO__", versao)
        credito = "Filmes do livro Fundação Bradesco 70 anos. Criação, produção e desenvolvimento: Têmpora studio."
        if f.suffix == ".html": t = t.replace("<head>", f"<head>\n  <!-- {credito} -->", 1)
        else: t = f"/* {credito} */\n" + t
        f.write_text(t, encoding="utf-8")
        for x in ("mavissimo", "dropbox", "google", "vimeo.com/", "youtube-nocookie", "ipapi", "ipwho", "notion", "planilha", "cronograma", "registro.js", "fb_registro", "fb:registro", "SEM_VIDEOS", "VIDEO_STATUS", "__VERSAO__", "apps.script"):
            assert x.lower() not in t.lower(), (str(f.relative_to(raiz)), x)
        # a parte pública não leva ao controle nem diz que ele existe
        if "controle" not in f.relative_to(raiz).parts: assert not re.search(r"\bcontrole\b|\bgravar\b", t, re.I), (str(f.relative_to(raiz)), "cita o controle")
        fora = [u for u in re.findall(r"https?://[^\s\"'`)<>]+", t) if "www.w3.org" not in u and "seu-endereco" not in u]
        print(f.relative_to(raiz), "ok", fora or "")
