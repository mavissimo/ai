// LEIA-ME do pacote "só arquivos" e a lista dos nomes dos vídeos, a partir de data.js. node gera.js <pasta do pacote> <data>
const fs = require("fs"), path = require("path"), [, , pac, versao] = process.argv, site = path.join(pac, "filmes-70-anos");
global.window = {}; require("vm").runInThisContext(fs.readFileSync(path.join(site, "data.js"), "utf8"));
const E = window.ESCOLAS, F = window.FOTOGRAFOS, D = window.DOCUMENTARIO, por = Object.fromEntries(E.map((e) => [e.id, e]));
const filmes = [[D.filme, "Documentário"], [D.trailer, "Trailer"]];
const bloco = (f) => { const v = f.visita && por[f.visita]; if (v) filmes.push([v.visita, `${v.cidade} · Visita`]); f.pilulas.forEach((p, i) => filmes.push([p, `${f.nome} · Pílula ${i + 1}`])); };
F.filter((f) => f.visita).forEach(bloco); F.filter((f) => !f.visita).forEach(bloco);
if (filmes.length !== 41 || new Set(filmes.map(([f]) => f.id)).size !== 41) throw new Error("esperava 41 filmes, vieram " + filmes.length);
filmes.forEach(([f]) => { if (!/^[a-z0-9-]+$/.test(f.id)) throw new Error("id fora do padrão: " + f.id); });
const h = (s) => s.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;"), aberto = [];
const semBio = F.filter((f) => !f.bio), semEnd = E.filter((e) => !e.endereco), conf = E.filter((e) => e.confirmar && e.endereco), nomes = (L) => L.map((e) => `${e.cidade} (${e.uf})`).join(", ");
if (semBio.length) aberto.push(`<li><b>Minibiografias</b> de ${semBio.length === F.length ? `todos os ${F.length}` : semBio.length} fotógrafos. Enquanto estiverem vazias, a seção “Sobre” não aparece.</li>`);
if (semEnd.length) aberto.push(`<li><b>Endereço que falta:</b> ${nomes(semEnd)}. No site, a linha do endereço não aparece.</li>`);
if (conf.length) aberto.push(`<li><b>Endereços para a Fundação conferir:</b> ${nomes(conf)}.</li>`);
const troca = { __VERSAO__: versao, __TOTAL__: filmes.length, __LISTA__: filmes.map(([f, n]) => `<tr><td>${n}</td><td><code>${f.id}.mp4</code></td></tr>`).join("\n"), __ABERTO__: aberto.join("\n"), __CSP__: h(fs.readFileSync(path.join(__dirname, "../csp.txt"), "utf8")) };
fs.writeFileSync(path.join(pac, "LEIA-ME.html"), fs.readFileSync(path.join(__dirname, "LEIA-ME.modelo.html"), "utf8").replace(/__[A-Z]+__/g, (k) => { if (!(k in troca)) throw new Error(k); return troca[k]; }));
// a mesma lista em texto, para quem prepara os vídeos e para o tools/conferir-videos.py
fs.writeFileSync(path.join(pac, "NOMES DOS VIDEOS.txt"), filmes.map(([f, n]) => `${f.id}.mp4`.padEnd(40) + n).join("\n") + "\n");
console.log(filmes.length, "filmes;", aberto.length, "itens em aberto");
