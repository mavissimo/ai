#!/bin/zsh
# Pacote "só arquivos" para o Bradesco: o site e a pasta dos vídeos, sem controle, login nem gravação no servidor.
# Um vídeo em videos/<id>.mp4 é um filme no site; sem ele, "Em breve". Avatares em fotografos/<id>.jpg.
# O nome do zip é fixo: refazer o pacote atualiza o mesmo arquivo e o link do Dropbox continua valendo.
# O pacote com controle continua em tools/empacotar-completo.sh. O nosso site não muda: tudo é feito sobre cópias.
# Uso: tools/empacotar-site.sh [pasta de saída]
set -e
ORIG="${0:A:h:h}"; P="$ORIG/tools/pacote-bradesco"
SAIDA="${1:-$HOME/Library/CloudStorage/Dropbox/AI/FB70 pacote Bradesco/so site e videos}"
DATA=$(date +%Y%m%d); NOME="fb70-site-dos-filmes"
TMP=$(mktemp -d)/$NOME; S="$TMP/filmes-70-anos"; mkdir -p "$S/videos" "$S/fotografos" "$SAIDA"
for f in index.html app.js styles.css player.css player.js data.js brasil-path.js; do cp "$ORIG/$f" "$S/"; done
cp -R "$ORIG/assets" "$S/assets"
cp "$P/estatico/filmes.js" "$S/"
python3 -I "$P/adapta.py" "$S" "$DATA" >/dev/null
# o que o adapta.py escreve pensando no pacote com controle
python3 -I - "$S" <<'PY'
import sys, pathlib
s = pathlib.Path(sys.argv[1])
for nome, de, para in (("data.js", "o vídeo dele é definido em dados/videos.json.", "o vídeo dele é o arquivo videos/<id>.mp4."),
                       ("app.js", "vindo de dados/videos.json (ver filmes.js)", "achado na pasta videos/ (ver filmes.js)"),
                       ("index.html", "lê dados/videos.json e abre o site", "procura os vídeos na pasta videos/ e abre o site")):
    p = s / nome; t = p.read_text(encoding="utf-8"); assert t.count(de) == 1, (nome, de); p.write_text(t.replace(de, para), encoding="utf-8")
for p in s.rglob("*"):
    if p.suffix in (".js", ".html", ".css"): assert "videos.json" not in p.read_text(encoding="utf-8"), p
PY
node -e 'global.window={};require("vm").runInThisContext(require("fs").readFileSync(process.argv[1],"utf8"));console.log(window.FOTOGRAFOS.map(f=>f.id).join("\n"))' "$S/data.js" | while read id; do cp "$S/assets/capas/$id-thumb.jpg" "$S/fotografos/$id.jpg"; done
node "$P/estatico/gera.js" "$TMP" "$(date +%d/%m/%Y)"
for f in "$S"/*.js; do node --check "$f"; done
xattr -cr "$TMP"; chmod -R u+rwX,go+rX "$TMP"
rm -rf "${SAIDA:?}/${NOME:?}" "${SAIDA:?}/${NOME:?}.zip"
(cd "${TMP:h}" && zip -qr -X "$SAIDA/$NOME.zip" "$NOME" -x '*.DS_Store' '*.sb-*')
(cd "$SAIDA" && unzip -q "$NOME.zip")
mkdir -p "$SAIDA/videos"   # onde ficam os vídeos finais, com os nomes certos (tools/conferir-videos.py confere)
echo "$SAIDA/$NOME.zip · $(du -h "$SAIDA/$NOME.zip" | cut -f1)"
