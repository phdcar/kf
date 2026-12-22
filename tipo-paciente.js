// Tipo da paciente (Carlos, 22/12): casa, tráfego pago, bio da Dra. Kamila; e nível pago (VIP, Queen).
// Lógica pura, sem rede e sem dados pessoais. Os dados chegam já resumidos pela função kf-tarefas.
// A equipe vê só ícone e nome do tipo. O valor pago nunca sai daqui.
(function (raiz) {
  'use strict';

  // Níveis do Faccia (Configurações > Relacionamento > Níveis): VIP a partir de R$ 10.000, Queen a partir de R$ 15.000 pagos.
  const LIMITE_VIP = 10000;
  const LIMITE_QUEEN = 15000;

  // Ícones no traço da página (SVG, cor do texto, claro e escuro). O rótulo vai no aria-label e no título.
  const S = (miolo) => '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + miolo + '</svg>';
  const ICONES = {
    casa: { svg: S('<path d="M4 11.2 12 4.8l8 6.4"/><path d="M6.5 10v9h11v-9"/><path d="M10.2 19v-4.6h3.6V19"/>'), rotulo: 'Da casa' },
    trafego: { svg: S('<path d="M4 10v4h3.2L15 18.5V5.5L7.2 10H4z"/><path d="M18.5 9.2a4 4 0 0 1 0 5.6"/><path d="M8.5 14.2l1.2 4.3"/>'), rotulo: 'Tráfego pago' },
    bio: { svg: S('<path d="M5 19C5 10.5 9.5 5.5 19 5c-.5 9.5-5.5 14-14 14z"/><path d="M5 19l7.5-7.5"/>'), rotulo: 'Bio da Dra. Kamila' },
    queen: { svg: S('<path d="M4.5 9l3.8 3.6L12 6.5l3.7 6.1L19.5 9l-1.6 9h-11.8z"/><path d="M7 20.5h10"/>'), rotulo: 'Queen' },
    vip: { svg: S('<path d="M12 4.2l2.3 4.7 5.2.7-3.8 3.6.9 5.2L12 16.1l-4.6 2.3.9-5.2-3.8-3.6 5.2-.7z"/>'), rotulo: 'VIP' },
  };

  // Nível pelo total pago (em reais). Abaixo de R$ 10.000 não há nível.
  function nivelDoValor(totalPago) {
    const v = Number(totalPago) || 0;
    if (v >= LIMITE_QUEEN) return 'queen';
    if (v >= LIMITE_VIP) return 'vip';
    return null;
  }

  // Origem do campo "Origem" do Kommo. É preenchido à mão: vazio ou fora da lista = sem ícone (não chutar).
  // "Trafego" = patrocinado; "Instagram" = bio da Dra. Kamila (orgânico).
  function origemDoKommo(valor) {
    const v = String(valor || '').trim().toLowerCase();
    if (v === 'trafego' || v === 'tráfego') return 'trafego';
    if (v === 'instagram') return 'bio';
    return null;
  }

  // Chave para casar nome: sem acento, minúscula, espaços colapsados.
  function chaveNome(nome) {
    return String(nome || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // Casa pelo nome completo, só quando é único dos dois lados. Primeiro nome, nome abreviado (ex.: "Carla F.")
  // ou nome repetido não casa: fica sem histórico, e a equipe não recebe ícone de casa por isso.
  // lista: nomes do Faccia (um item por paciente). Devolve o índice casado ou -1.
  function casarPorNome(nomeKommo, nomesFaccia) {
    const k = chaveNome(nomeKommo);
    const partes = k.split(' ');
    if (partes.length < 2 || partes.some(w => w.length < 2 || /\.$/.test(w))) return -1;
    let achou = -1, n = 0;
    (nomesFaccia || []).forEach((nome, i) => {
      if (chaveNome(nome) === k) { achou = i; n++; }
    });
    return n === 1 ? achou : -1;
  }

  // Tipo final. Prioridade: da casa > tráfego/bio. Da casa vale sobre a origem do lead (regra de 10/12).
  // Entrada: { casa: bool, origem: 'trafego'|'bio'|null, nivel: 'vip'|'queen'|null, provavel: bool }
  // provavel = casou só pelo nome completo; a equipe vê o ícone com "provável" no rótulo.
  function tipoPaciente(d) {
    const dados = d || {};
    const saida = { tipo: null, icone: '', rotulo: '', nivel: null, icone_nivel: '', rotulo_nivel: '' };
    if (dados.casa) saida.tipo = 'casa';
    else if (dados.origem === 'trafego' || dados.origem === 'bio') saida.tipo = dados.origem;
    if (saida.tipo) {
      const base = ICONES[saida.tipo];
      saida.icone = base.svg;
      saida.rotulo = dados.provavel && saida.tipo === 'casa' ? base.rotulo + ' (provável)' : base.rotulo;
    }
    if (dados.nivel && ICONES[dados.nivel]) {
      saida.nivel = dados.nivel;
      saida.icone_nivel = ICONES[dados.nivel].svg;
      saida.rotulo_nivel = ICONES[dados.nivel].rotulo;
    }
    return saida;
  }

  const api = { ICONES, LIMITE_VIP, LIMITE_QUEEN, nivelDoValor, origemDoKommo, chaveNome, casarPorNome, tipoPaciente };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.TipoPaciente = api;
})(typeof window !== 'undefined' ? window : globalThis);
