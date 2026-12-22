// Confere se a versão do código, o version.json e o endereço dos arquivos da página estão alinhados.
// Uso: node scripts/checar-versao.mjs   (sai com código 1 se algo não bater)
import { readFileSync } from 'node:fs';

const app = readFileSync('app.js', 'utf8');
const html = readFileSync('index.html', 'utf8');
const versaoJs = Number(app.match(/const VERSAO = (\d+);/)?.[1]);
const versaoJson = Number(JSON.parse(readFileSync('version.json', 'utf8')).v);
const jsNaPagina = Number(html.match(/app\.js\?v=(\d+)/)?.[1]);
const cssNaPagina = Number(html.match(/app\.css\?v=(\d+)/)?.[1]);

const erros = [];
if (!versaoJs) erros.push('não achei "const VERSAO = N;" em app.js');
if (!versaoJson) erros.push('não achei "v" em version.json');
if (versaoJs && versaoJson && versaoJs !== versaoJson) erros.push(`VERSAO (${versaoJs}) é diferente de version.json (${versaoJson})`);
if (versaoJs && jsNaPagina !== versaoJs) erros.push(`index.html carrega app.js?v=${jsNaPagina}, deveria ser ${versaoJs}`);
if (versaoJs && cssNaPagina !== versaoJs) erros.push(`index.html carrega app.css?v=${cssNaPagina}, deveria ser ${versaoJs}`);

if (erros.length) {
  console.error('Versões não batem:\n- ' + erros.join('\n- '));
  process.exit(1);
}
console.log(`Versões alinhadas: ${versaoJs}`);
