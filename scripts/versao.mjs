// Troca a versão do app em um só comando, nos quatro lugares que scripts/checar-versao.mjs confere:
// VERSAO em app.js, version.json, app.js?v= e app.css?v= em index.html.
// Uso: node scripts/versao.mjs 97   (depois roda a checagem e sai com código 1 se algo não bater)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const nova = Number(process.argv[2]);
if (!Number.isInteger(nova) || nova < 1) {
  console.error('Uso: node scripts/versao.mjs <número inteiro da nova versão>');
  process.exit(2);
}

const app = readFileSync('app.js', 'utf8');
const atual = Number(app.match(/const VERSAO = (\d+);/)?.[1]);
if (!atual) {
  console.error('Não achei "const VERSAO = N;" em app.js');
  process.exit(1);
}
if (nova <= atual) {
  console.error(`A nova versão (${nova}) precisa ser maior que a atual (${atual}).`);
  process.exit(1);
}

writeFileSync('app.js', app.replace(/const VERSAO = \d+;/, `const VERSAO = ${nova};`));
writeFileSync('version.json', `{"v": ${nova}}\n`);

const html = readFileSync('index.html', 'utf8');
writeFileSync(
  'index.html',
  html
    .replace(/app\.css\?v=\d+/, `app.css?v=${nova}`)
    .replace(/app\.js\?v=\d+/, `app.js?v=${nova}`),
);

console.log(`Versão ${atual} → ${nova} em app.js, version.json e index.html.`);
execFileSync(process.execPath, ['scripts/checar-versao.mjs'], { stdio: 'inherit' });
