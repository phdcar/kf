import { tratadaPelaUltima as f } from './aceite-regras.mjs';
const casos = [
  ['Certo', true, 'aceite'], ['ok!!', true, 'aceite'], ['Combinado 👍', true, 'aceite'], ['pode ser', true, 'aceite'],
  ['Obrigada!', true, 'agradecimento'], ['Muito obrigada, bom dia', true, 'agradecimento'], ['valeu', true, 'agradecimento'],
  ['Ok vou procurar um tempinho pra ir aí', false, null],   // compromisso vago: fica no alerta
  ['Certo, e quanto custa?', false, null],                  // pergunta: fica no alerta
  ['Obrigada, mas não posso sexta', false, null],           // pedido de mudança: fica no alerta
  ['Pode ser?', false, null],
  ['', false, null],
];
let falhou = 0;
for (const [txt, tr, mot] of casos) {
  const r = f(txt);
  if (r.tratada !== tr || r.motivo !== mot) { falhou++; console.log('FALHOU', JSON.stringify(txt), r); }
}
console.log(falhou ? `${falhou} falha(s)` : `ok: ${casos.length} casos`);
process.exit(falhou ? 1 : 0);
