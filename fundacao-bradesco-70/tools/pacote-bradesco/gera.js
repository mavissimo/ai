// Gera dados/videos.json (tudo em "Em breve") e o LEIA-ME a partir de data.js. node gera.js <pasta do pacote> <versao>
const fs = require("fs"), path = require("path"), [, , pac, versao] = process.argv, site = path.join(pac, "site");
global.window = {}; require("vm").runInThisContext(fs.readFileSync(path.join(site, "data.js"), "utf8"));
const E = window.ESCOLAS, F = window.FOTOGRAFOS, D = window.DOCUMENTARIO, por = Object.fromEntries(E.map((e) => [e.id, e]));
const filmes = [[D.filme, "Documentário"], [D.trailer, "Trailer"]];
const bloco = (f) => { const v = f.visita && por[f.visita]; if (v) filmes.push([v.visita, `${v.cidade} · Visita`]); f.pilulas.forEach((p, i) => filmes.push([p, `${f.nome} · Pílula ${i + 1}`])); };
F.filter((f) => f.visita).forEach(bloco); F.filter((f) => !f.visita).forEach(bloco);
if (filmes.length !== 41 || new Set(filmes.map(([f]) => f.id)).size !== 41) throw new Error("esperava 41 filmes, vieram " + filmes.length);
fs.writeFileSync(path.join(site, "dados/videos.json"), JSON.stringify({ atualizado: "", filmes: Object.fromEntries(filmes.map(([f]) => [f.id, { video: "", noSite: false }])), fotografos: {} }, null, 2) + "\n");
const h = (s) => s.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;"), le = (f) => fs.readFileSync(path.join(__dirname, f), "utf8"), aberto = [];
const semBio = F.filter((f) => !f.bio), semEnd = E.filter((e) => !e.endereco), conf = E.filter((e) => e.confirmar && e.endereco), nomes = (L) => L.map((e) => `${e.cidade} (${e.uf})`).join(", ");
if (semBio.length) aberto.push(`<li><b>Minibiografias</b> de ${semBio.length === F.length ? `todos os ${F.length}` : semBio.length} fotógrafos. Enquanto estiverem vazias em <code>data.js</code>, a seção “Sobre” não aparece.</li>`);
if (semEnd.length) aberto.push(`<li><b>Endereço que falta:</b> ${nomes(semEnd)}. No site, a linha do endereço não aparece.</li>`);
if (conf.length) aberto.push(`<li><b>Endereços para a Fundação conferir:</b> ${nomes(conf)}.</li>`);
const troca = { __VERSAO__: versao, __TOTAL__: filmes.length, __LISTA__: filmes.map(([f, n]) => `<tr><td>${n}</td><td><code>${f.id}.mp4</code></td></tr>`).join("\n"), __ABERTO__: aberto.join("\n"), __HTACCESS__: h(le("htaccess.txt")), __CSP__: h(le("csp.txt")), __APACHE__: h(le("apache-gravacao.txt")), __NGINX__: h(le("nginx-filmes-70-anos.conf")) };
fs.writeFileSync(path.join(pac, "LEIA-ME.html"), le("LEIA-ME.modelo.html").replace(/__[A-Z]+__/g, (k) => { if (!(k in troca)) throw new Error(k); return troca[k]; }));
console.log(filmes.length, "filmes;", aberto.length, "itens em aberto");
