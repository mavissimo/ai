#!/bin/zsh
# Pacote completo para o Bradesco administrar: mapa dos filmes + página de controle + LEIA-ME.
# Sem planilha, Notion, Dropbox, registro, visitas nem cronograma. O nosso site não muda: tudo é feito sobre cópias.
# Os vídeos não vão junto; a ligação é por dados/videos.json. (Só o mapa, sem controle: tools/empacotar.sh)
# Uso: tools/empacotar-completo.sh [pasta de saída]
set -e
ORIG="${0:A:h:h}"; P="$ORIG/tools/pacote-bradesco"
SAIDA="${1:-$HOME/Library/CloudStorage/Dropbox/AI/FB70 pacote Bradesco}"
DATA=$(date +%Y%m%d); NOME="fb70-site-dos-filmes-$DATA"
TMP=$(mktemp -d)/$NOME; mkdir -p "$TMP/site" "$SAIDA"
for f in index.html app.js styles.css player.css player.js data.js brasil-path.js; do cp "$ORIG/$f" "$TMP/site/"; done
cp -R "$ORIG/assets" "$TMP/site/assets"
cp -R "$P/modelo/." "$TMP/site/"
mkdir -p "$TMP/site/dados"
mkdir "$TMP/servidor"; cp "$P/nginx-filmes-70-anos.conf" "$P/conferir-instalacao.sh" "$TMP/servidor/"
python3 -I "$P/adapta.py" "$TMP/site" "$DATA"
node "$P/gera.js" "$TMP" "$(date +%d/%m/%Y)"
for f in "$TMP"/site/*.js "$TMP"/site/controle/*.js; do node --check "$f"; done
xattr -cr "$TMP"; chmod -R u+rwX,go+rX "$TMP"
rm -rf "${SAIDA:?}/${NOME:?}" "${SAIDA:?}/${NOME:?}.zip"
(cd "${TMP:h}" && zip -qr -X "$SAIDA/$NOME.zip" "$NOME" -x '*.DS_Store' '*.sb-*')
(cd "$SAIDA" && unzip -q "$NOME.zip")
echo "$SAIDA/$NOME.zip · $(du -h "$SAIDA/$NOME.zip" | cut -f1)"
