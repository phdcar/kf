// Guarda contra o texto feminino fixo para a paciente (23/12, Carlos: tratar um homem como "ela" é gravíssimo).
// Falha se uma frase proibida voltar a aparecer em app.js (texto visível e prompts).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const proibidas = [
  'para ela', 'Para ela', 'Ela escreveu', 'Ela escreve', 'ela escrever', 'ela responder',
  'mensagens dela', 'que ela disse', 'que ela já disse', 'bem cuidada', 'Comece por ${at === 1 ? \'ela\'',
  "'Ela'", 'ela ainda', 'o que ela', 'com ela',
];
const achados = proibidas.filter(p => src.includes(p));
assert.deepStrictEqual(achados, [], 'texto feminino para a paciente voltou: ' + achados.join(' | '));
console.log('genero: ok');
