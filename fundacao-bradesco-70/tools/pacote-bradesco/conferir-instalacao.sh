#!/bin/sh
# Confere a instalação do site dos filmes. Não mexe no site nem na lista de filmes.
# Para saber se a gravação está protegida, tenta gravar um arquivo de 1 byte sem login.
# Se conseguir, o script avisa: apague videos/conferencia.mp4 e corrija o login.
# Uso:  sh conferir-instalacao.sh https://seu-endereco/filmes-70-anos [usuario]
# Com o usuário do controle, confere também o login (a senha é pedida na hora).
[ -n "$1" ] || { echo "Uso: sh $0 https://seu-endereco/filmes-70-anos [usuario]"; exit 2; }
U="${1%/}"; FALHAS=0
if [ -n "$2" ]; then
  printf "Senha de %s: " "$2"; stty -echo 2>/dev/null; read -r S; stty echo 2>/dev/null; echo
fi
ver() { # texto, códigos aceitos, opções do curl
  T="$1"; OK="$2"; shift 2
  R=$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$@")
  case " $OK " in *" $R "*) echo "  ok     $T ($R)";; *) echo "  FALHA  $T (veio $R, esperado: $OK)"; FALHAS=$((FALHAS+1));; esac
}
cab() { # texto, trecho esperado, opções do curl
  T="$1"; Q="$2"; shift 2
  if curl -s -m 20 -D - -o /dev/null "$@" | grep -qi "$Q"; then echo "  ok     $T"; else echo "  FALHA  $T (não veio: $Q)"; FALHAS=$((FALHAS+1)); fi
}
logado() { printf 'user = "%s:%s"\n' "$USUARIO" "$(printf %s "$S" | sed 's/[\\"]/\\&/g')" | curl -K - "$@"; }
echo "Site"
ver "o mapa abre" "200" "$U/"
cab "lista dos filmes sem cache" "cache-control:.*no-cache" "$U/dados/videos.json"
cab "tipo .json" "content-type: application/json" "$U/dados/videos.json"
cab "tipo .woff2" "content-type: font/woff2" "$U/assets/fonts/sen-latin-400-normal.woff2"
ver "pedido parcial (Range), usado pelos vídeos" "206" -H "Range: bytes=0-9" "$U/assets/og.png"
ver "vídeo que não existe dá 404" "404" -I "$U/videos/nao-existe.mp4"
echo "Segurança"
ver "o controle pede login" "401 403 302 303" "$U/controle/"
ver "os arquivos do controle também" "401 403 302 303" "$U/controle/controle.js"
ver "não grava vídeo sem login" "401 403 302 303" -X PUT --data x "$U/controle/gravar/videos/conferencia.mp4"
ver "não abre a lista de gravação sem login" "401 403 302 303" "$U/controle/gravar/dados/videos.json"
ver "não grava pelo endereço público" "401 403 404 405" -X PUT --data x "$U/videos/conferencia.mp4"
if [ -n "$2" ]; then
  USUARIO="$2"; echo "Com login"
  for L in "o controle abre|200|GET|controle/" "a gravação está ligada (sem o http_dav_module, este item falha)|200|GET|controle/gravar/dados/videos.json" \
           "não grava fora de vídeos e lista|403 404 405|PUT|controle/gravar/conferencia.txt" \
           "não apaga arquivos|403 404 405|DELETE|controle/gravar/videos/nao-existe.mp4"; do
    T=${L%%|*}; L=${L#*|}; OK=${L%%|*}; L=${L#*|}; M=${L%%|*}; C=${L#*|}
    R=$(logado -s -o /dev/null -m 20 -w '%{http_code}' -X "$M" "$U/$C")
    case " $OK " in *" $R "*) echo "  ok     $T ($R)";; *) echo "  FALHA  $T (veio $R, esperado: $OK)"; FALHAS=$((FALHAS+1));; esac
  done
fi
T=$(curl -s -o /dev/null -m 20 -w '%{http_code}' -I "$U/videos/conferencia.mp4")
[ "$T" = 200 ] && { echo; echo "ATENÇÃO: o servidor aceitou gravar sem login. Corrija o login e apague videos/conferencia.mp4."; }
echo; [ "$FALHAS" = 0 ] && echo "Tudo certo." || { echo "$FALHAS item(ns) para ver. O LEIA-ME, item 12, ajuda a achar a causa."; exit 1; }
