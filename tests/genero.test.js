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

// base de objeções (23/12): o gênero da paciente não aparece no feminino fixo.
// "ela" para a Dra. Kamila, a consulta, a queixa ou a equipe fica de fora da lista.
const obj = fs.readFileSync(path.join(__dirname, '..', 'objecoes.js'), 'utf8');
const proibidasBase = [
  'ela quer', 'Ela quer', 'ela tem medo', 'Ela tem medo', 'ela precisa', 'Ela precisa',
  'ela já', 'Ela já', 'ela conclui', 'ela costuma', 'ela ainda', 'ela recusar', 'ela pagar',
  'ela esqueceu', 'ela mandar', 'ela pensa', 'ela mesma percebe', 'dela mesma', 'tempo dela',
  'rotina dela', 'prioridade dela', 'critério dela', 'dito por ela', 'a queixa dela', 'dito por ela',
];
const achadosBase = proibidasBase.filter(p => obj.includes(p));
assert.deepStrictEqual(achadosBase, [], 'objecoes.js com feminino fixo para a paciente: ' + achadosBase.join(' | '));
console.log('genero base: ok');
