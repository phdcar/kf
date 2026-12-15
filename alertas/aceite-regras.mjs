// Regras simples para saber se a última mensagem da paciente já foi tratada (aceite curto ou agradecimento).
// Só texto: nada aqui chama a IA nem grava nada. Quem usa decide o que fazer com o resultado.

const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const limpo = s => semAcento(s).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// frases inteiras de aceite (depois de limpar pontuação e emojis)
const ACEITE = new Set([
  'certo', 'ok', 'okay', 'okk', 'okok', 'blz', 'beleza', 'combinado', 'combinadinho', 'perfeito', 'fechado',
  'fechou', 'pode ser', 'pode sim', 'tudo bem', 'tudo certo', 'ta bom', 'ta certo', 'esta bom', 'otimo', 'show',
  'sim', 'confirmo', 'confirmado', 'top', 'maravilha', 'isso', 'de acordo', 'combinamos', 'pode', 'ok combinado',
]);
// palavras que tiram a mensagem da lista de "tratada": pergunta, dúvida, pedido de mudança
const PERGUNTA = /\b(nao|mas|porem|quanto|preco|valor|quando|quais|qual|poderia|pode|duvida|remarcar|cancelar|desmarc|quero|queria|gostaria|como|onde|tem|teria|sera)\b/;

// Retorna { tratada, motivo }. Em dúvida, tratada: false (o alerta continua).
export function tratadaPelaUltima(texto) {
  const t = String(texto || '');
  if (!t.trim()) return { tratada: false, motivo: null };
  if (t.includes('?')) return { tratada: false, motivo: null };
  const n = limpo(t);
  if (!n) return { tratada: false, motivo: null };
  if (ACEITE.has(n)) return { tratada: true, motivo: 'aceite' };
  if (n.split(' ').length <= 8 && /\b(obrigad[ao]s?|agradec\w*|valeu|gratidao|grata)\b/.test(n) && !PERGUNTA.test(n)) {
    return { tratada: true, motivo: 'agradecimento' };
  }
  return { tratada: false, motivo: null };
}
