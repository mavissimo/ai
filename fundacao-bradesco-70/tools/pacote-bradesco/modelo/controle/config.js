// Como a página de controle publica as mudanças.
//
// gravarEm: ""  (padrão) — o servidor não precisa de nenhum programa: "Publicar" baixa o arquivo videos.json
//           e quem administra o site o coloca na pasta dados/, no lugar do atual.
//
// gravarEm: "/endereco" — "Publicar" grava direto: a página envia o novo videos.json por HTTP PUT para esse
//           endereço, no mesmo servidor e com a mesma autenticação da página. O contrato está no LEIA-ME.
window.CONTROLE = { gravarEm: "" };
