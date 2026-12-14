// Por onde a página de controle grava no servidor: upload dos vídeos e publicação.
// É um caminho protegido por login, liberado pela equipe do servidor (LEIA-ME, item 5).
// Enquanto não existir, a página continua funcionando: os vídeos vão direto para a pasta videos/
// e "Publicar" baixa o arquivo videos.json para ser colocado na pasta dados/.
//
// protegidoPorRede: a página se tranca se perceber que abre sem login. Mude para true só se o acesso
// for limitado de outro jeito (rede interna ou VPN) e não houver login.
window.CONTROLE = { gravarEm: "gravar/", protegidoPorRede: false };
