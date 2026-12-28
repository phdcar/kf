// Leitura do cabeçalho dos áudios (28/12) para a função temporária kf-medir-audios.
// Os arquivos de teste são gerados com ffmpeg; sem ffmpeg, os testes de formato são pulados. Uso: node tests/medir-cabecalho.test.js
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');
const src = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/kf-medir-audios/index.ts'), 'utf8');
const bloco = src.slice(src.indexOf('// BEGIN medir-cabecalho'), src.indexOf('// END medir-cabecalho'));
const { medirCabecalho } = new Function(`${bloco}; return { medirCabecalho };`)();

// formato desconhecido: nada estimado
let r = medirCabecalho(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
assert.strictEqual(r.formato, 'desconhecido');
assert.strictEqual(r.duracao_s, null);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medir-'));
const gerar = (nome, args) => {
  const arq = path.join(dir, nome);
  try { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5', ...args, arq]); return arq; }
  catch { return null; }
};
const temFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version']); return true; } catch { return false; } })();
if (!temFfmpeg) { console.log('ffmpeg ausente: testes de formato pulados'); process.exit(0); }

// Ogg/Opus mono a 16 kbps, 5 s
const ogg = gerar('a16.ogg', ['-ac', '1', '-c:a', 'libopus', '-b:a', '16k']);
if (ogg) {
  r = medirCabecalho(new Uint8Array(fs.readFileSync(ogg)));
  assert.strictEqual(r.formato, 'ogg');
  assert.strictEqual(r.codec, 'opus');
  assert.strictEqual(r.canais, 1);
  assert.ok(Math.abs(r.duracao_s - 5) < 0.1, `duração ogg ${r.duracao_s}`);
  const kbps = fs.statSync(ogg).size * 8 / r.duracao_s / 1000;
  assert.ok(kbps > 12 && kbps < 20, `taxa ogg ${kbps}`);
}

// M4A/AAC a 32 kbps, 5 s
const m4a = gerar('a32.m4a', ['-ac', '1', '-c:a', 'aac', '-b:a', '32k']);
if (m4a) {
  r = medirCabecalho(new Uint8Array(fs.readFileSync(m4a)));
  assert.strictEqual(r.formato, 'mp4');
  assert.strictEqual(r.codec, 'aac (mp4a)');
  assert.ok(Math.abs(r.duracao_s - 5) < 0.1, `duração m4a ${r.duracao_s}`);
}

// Opus dentro de MP4, se o ffmpeg aceitar
const mp4o = gerar('o16.mp4', ['-ac', '1', '-c:a', 'libopus', '-b:a', '16k', '-strict', '-2']);
if (mp4o) {
  r = medirCabecalho(new Uint8Array(fs.readFileSync(mp4o)));
  assert.strictEqual(r.formato, 'mp4');
  assert.strictEqual(r.codec, 'opus');
  assert.ok(Math.abs(r.duracao_s - 5) < 0.2, `duração mp4 opus ${r.duracao_s}`);
}

fs.rmSync(dir, { recursive: true, force: true });
console.log('medir-cabecalho: ok');
