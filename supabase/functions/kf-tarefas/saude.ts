// Aviso automático de falha (29/12, pedido do Carlos). Lógica pura, sem acesso ao banco nem à rede:
// index.ts liga isto ao fetch, ao banco e ao envio de push. Testes em tests/saude.test.mts.
// Regras:
//  - Conta só o que indica queda: erro de rede, 5xx, 401 (chave recusada) e cota esgotada (OpenAI/Anthropic).
//  - Não conta 403/404 numa conversa (é normal), 429 do Faccia (limite de chamadas) nem tempo esgotado do nosso lado.
//  - Por pedido: se algum acesso ao serviço deu certo, o serviço respondeu; a falha não conta.
//  - Só o código (503, rede, cota, sem rodar) sai daqui. Nunca texto de resposta, link, nome ou telefone.

export const SERVICO_POR_HOST: [string, string][] = [
  ['kfclnc979.kommo.com', 'kommo'],
  ['haqgxpytunycaaptkqmf.supabase.co', 'faccia'],
  ['api.anthropic.com', 'ia'],
  ['api.openai.com', 'transcricao'],
];

export const SERVICOS_PESSOAS = ['kommo', 'faccia', 'ia', 'transcricao'];  // os que a equipe sente

export const NOME_SERVICO: Record<string, string> = {
  kommo: 'Kommo',
  faccia: 'Faccia',
  ia: 'IA (Claude)',
  transcricao: 'transcrição (OpenAI)',
  'rotina-aquecer': 'rotina de 5 minutos (aquecer as conversas)',
  'rotina-cruzar': 'rotina diária de cruzar as cópias',
  'rotina-descartar': 'arquivo de áudios (descarte diário)',
  'rotina-lembrete-9h': 'lembrete das 9h',
  'rotina-lembrete-15h': 'lembrete das 15h',
};

// Dica curta para o Carlos, por serviço (sem dados de paciente)
const DICA: Record<string, string> = {
  kommo: 'Veja se o Kommo abre no navegador e se o token do Kommo ainda vale.',
  faccia: 'Veja se a agenda do Faccia abre e se a chave da API ainda vale.',
  ia: 'Veja o saldo e a chave da Anthropic.',
  transcricao: 'Veja o saldo da OpenAI (pré-pago, recarga desligada).',
};

// O que a equipe vê, uma linha só, gentil e sem números (o primeiro serviço da lista vence)
export const LINHA_EQUIPE: Record<string, string> = {
  kommo: 'O Kommo está demorando para responder. Confira as conversas direto nele por enquanto.',
  faccia: 'A agenda do Faccia pode estar atrasada. Confirme a consulta no próprio Faccia antes de combinar.',
  ia: 'As sugestões da IA estão fora do ar por enquanto. Siga pela sua experiência e pela abordagem de sempre.',
  transcricao: 'Os áudios não estão sendo ouvidos agora. Peça à paciente que escreva o que quer dizer.',
};

const COTA_RE = /insufficient_quota|credit balance|billing|quota/i;

export type Resultado = 'ok' | 'falha' | 'nada';

// Classifica uma resposta (ou um erro de rede) de um serviço externo.
// erroNome: nome do erro lançado pelo fetch (AbortError/TimeoutError = tempo esgotado do nosso lado, não conta).
export function classificar(servico: string, status: number | null, corpo = '', erroNome = ''): { r: Resultado; c: string } {
  if (status === null) {
    if (/abort|timeout/i.test(erroNome)) return { r: 'nada', c: '' };
    return { r: 'falha', c: 'rede' };
  }
  if (status === 204 || (status >= 200 && status < 300)) return { r: 'ok', c: '' };
  if (status >= 500) return { r: 'falha', c: String(status) };
  if (status === 401) return { r: 'falha', c: '401' };
  if ([400, 402, 403, 429].includes(status) && COTA_RE.test(corpo)) return { r: 'falha', c: 'cota' };
  return { r: 'nada', c: '' };  // 403/404 numa conversa, 429 de limite, 400 de pedido: normal
}

// Acumula o que aconteceu num pedido e devolve os eventos para gravar de uma vez.
export function criarAcumulador() {
  let ok = new Set<string>();
  let falhou = new Map<string, string>();
  return {
    resultado(servico: string, r: Resultado, c = '') {
      if (r === 'ok') ok.add(servico);
      else if (r === 'falha' && !falhou.has(servico)) falhou.set(servico, c);
    },
    batimento(rotina: string) { ok.add(rotina); },
    // zera e devolve os eventos. Se o serviço respondeu em algum acesso do pedido, a falha não vale.
    fechar(): { s: string; ok: boolean; c?: string }[] {
      const eventos: { s: string; ok: boolean; c?: string }[] = [];
      for (const s of ok) eventos.push({ s, ok: true });
      for (const [s, c] of falhou) if (!ok.has(s)) eventos.push({ s, ok: false, c });
      ok = new Set(); falhou = new Map();
      return eventos;
    },
  };
}

export type Acao = { servico: string; acao: 'falha' | 'volta'; codigo?: string };

// Texto do push para o Carlos. Só nome do serviço, código e uma dica.
export function textoAviso(a: Acao): { titulo: string; corpo: string } {
  const nome = NOME_SERVICO[a.servico] || a.servico;
  if (a.acao === 'volta') return { titulo: `Plano KF: ${nome} voltou`, corpo: 'Voltou a responder. Nada a fazer.' };
  if (a.servico.startsWith('rotina-')) {
    return { titulo: `Plano KF: ${nome} parou`, corpo: 'Não rodou no horário esperado. Confira o agendamento no pg_cron e o último retorno no pg_net.' };
  }
  // cota esgotada: o que fazer, sem nenhum dado de paciente
  if (a.codigo === 'cota' && a.servico === 'transcricao') {
    return { titulo: 'Plano KF: transcrição (OpenAI) sem saldo', corpo: 'Recarregue o crédito da OpenAI (a chave kf-tarefas, segredo OPENAI_API_KEY). Enquanto isso, a ficha pede para escrever o áudio.' };
  }
  if (a.codigo === 'cota' && a.servico === 'ia') {
    return { titulo: 'Plano KF: IA (Claude) sem saldo', corpo: 'Recarregue o crédito da Anthropic. Enquanto isso, a equipe segue pela abordagem de sempre.' };
  }
  const cod = a.codigo ? ` (código ${a.codigo})` : '';
  return { titulo: `Plano KF: ${nome} parou`, corpo: `Sem resposta ou com erro${cod} em 3 tentativas seguidas. ${DICA[a.servico] || ''}`.trim() };
}

// Linha da equipe: a primeira na ordem dos serviços que estão fora (ou vazio).
export function linhaEquipe(fora: string[] | null | undefined): string {
  if (!Array.isArray(fora)) return '';
  const s = SERVICOS_PESSOAS.find(x => fora.includes(x));
  return s ? LINHA_EQUIPE[s] : '';
}
