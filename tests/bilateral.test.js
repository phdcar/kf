// Responsável nos dois sentidos, aplicativo e Kommo (23/12). Dados fictícios. Rodar: node --test tests/bilateral.test.js
// A parte da função roda sempre. A do banco precisa de um Postgres vazio: PG_TESTE="postgres://..." (nunca o de produção).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const raiz = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(raiz, 'supabase/functions/kf-tarefas/index.ts'), 'utf8');
const ini = src.indexOf('// BEGIN responsavel-bilateral'), fim = src.indexOf('// END responsavel-bilateral');
assert.ok(ini > 0 && fim > ini, 'bloco responsavel-bilateral não encontrado');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(src.slice(ini, fim) + '\n;this.ultimasMudancas=ultimasMudancas;this.comResponsavel=comResponsavel;', ctx);
const { ultimasMudancas, comResponsavel } = ctx;
const igual = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);

// formato real do evento, conferido em 23/12 na API do Kommo
const OPC = { renata: 1011000, deise: 1011002, isis: 1406398 };
const valor = (p, text = p) => p ? [{ custom_field_value: { field_id: 1251444, field_type: 4, enum_id: OPC[p], text } }] : [];
const evento = (lead, de, para, em) => ({ type: 'custom_field_1251444_value_changed', entity_id: lead, entity_type: 'lead', created_at: em, value_before: valor(de), value_after: valor(para) });

test('fica a mudança mais recente de cada lead, em qualquer ordem', () => {
  const a = evento(1, 'renata', 'isis', 100), b = evento(1, 'isis', 'deise', 200), c = evento(2, 'deise', 'renata', 50);
  for (const l of [[a, b, c], [b, a, c]]) igual(ultimasMudancas(l).sort((x, y) => x.lead - y.lead), [{ lead: 1, de: 'isis', para: 'deise', em: 200 }, { lead: 2, de: 'deise', para: 'renata', em: 50 }]);
});
test('vale o número da opção, mesmo com o nome antigo', () => {
  igual(ultimasMudancas([{ ...evento(1, null, 'renata', 1), value_after: valor('renata', 'Comercial') }]), [{ lead: 1, de: null, para: 'renata', em: 1 }]);
});
test('campo esvaziado: para fica nulo e a paciente volta para quem cuida do funil', () => {
  const [m] = ultimasMudancas([evento(1, 'isis', null, 1000)]);
  igual(m, { lead: 1, de: 'isis', para: null, em: 1000 });
  assert.strictEqual(comResponsavel({ dono: 'isis', donoFunil: 'renata' }, null, m, 900e3).dono, 'renata');
});
test('mudança do Kommo mais nova que a lista em cache aparece já; lista mais nova que a mudança prevalece', () => {
  const m = { lead: 1, de: null, para: 'deise', em: 1000 };
  assert.strictEqual(comResponsavel({ dono: 'renata' }, null, m, 900e3).dono, 'deise');
  assert.strictEqual(comResponsavel({ dono: 'renata' }, null, m, 2000e3).dono, 'renata');
});
test('troca guardada prevalece e leva de quem veio', () => {
  const x = comResponsavel({ dono: 'renata' }, { para: 'isis', de: 'renata', quem: 'Deise', porque: 'x', em: 'y' }, null, 0);
  assert.strictEqual(x.dono, 'isis'); assert.strictEqual(x.transferida.de, 'renata');
});

// ---------- banco ----------
const PG = process.env.PG_TESTE;
const sql = q => execFileSync('psql', [PG, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { input: q, encoding: 'utf8' }).trim();
const arquivo = n => fs.readFileSync(path.join(raiz, 'supabase', n), 'utf8');
const seg = () => Date.now() / 1000;
const espera = ms => new Promise(r => setTimeout(r, ms));
const doKommo = (...l) => sql(`select public.tarefas_srv_responsavel_kommo('${JSON.stringify(l.map(m => ({ ...m, lead: String(m.lead) })))}')`);
const doApp = (lead, para, de) => sql(`select public.transferir_paciente('chave-de-teste-renata', '${lead}', 'x', '${para}', ${de ? `'${de}'` : 'null'}, 'Transferida pela equipe')`);
const guardada = lead => sql(`select para || ',' || coalesce(de,'') || ',' || quem from tarefas.donos where chave = 'L${lead}'`);
const tarefa = (lead, pessoa) => sql(`insert into tarefas.tarefas (data, pessoa, k, grupo, dados) values (tarefas.hoje(), '${pessoa}', 'k${lead}', 'g1', '{"n":"Teste","lead":"${lead}"}') returning id`);
const lista = id => sql(`select pessoa from tarefas.tarefas where id = ${id}`);

test('banco', { skip: PG ? false : 'sem PG_TESTE' }, async t => {
  sql(`do $$ begin create role anon; create role authenticated; create role service_role; exception when duplicate_object then null; end $$;
    create schema if not exists extensions; create extension if not exists pgcrypto schema extensions;`);
  sql(arquivo('schema.sql'));
  sql(`create table if not exists tarefas.ajustes (id bigserial primary key, tarefa bigint not null references tarefas.tarefas(id) on delete cascade, quem text not null references tarefas.pessoas(id),
      em timestamptz not null default now(), campo text not null, de text, para text not null, porque text not null, pendencia boolean not null default false, regra text, aval text, aval_em timestamptz, aval_porque text);
    create or replace function tarefas.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Bahia')::date $$;
    create or replace function tarefas.json_tarefa(t tarefas.tarefas) returns jsonb language sql stable as $$ select to_jsonb(t) $$;
    insert into tarefas.pessoas (id, nome, papel, ordem) values ('renata','Renata','equipe',1),('deise','Deise','equipe',2),('isis','Isis','equipe',3),('carlos','Carlos','dono',4) on conflict (id) do nothing;
    update tarefas.pessoas set chave_hash = encode(extensions.digest('chave-de-teste-' || id, 'sha256'), 'hex');`);
  sql(arquivo('migracao-transferir-pacientes-23-12.sql'));
  sql(arquivo('migracao-bilateral-23-12.sql'));
  sql(arquivo('migracao-bilateral-23-12.sql'));  // pode rodar de novo

  await t.test('mudou no Kommo depois do aplicativo: vale o Kommo, e a tarefa de hoje vai junto', () => {
    const id = tarefa(11, 'renata');
    doApp(11, 'isis', 'renata');
    assert.strictEqual(lista(id), 'isis');
    doKommo({ lead: 11, de: 'isis', para: 'deise', em: seg() + 5 });
    assert.strictEqual(guardada(11), 'deise,isis,kommo');
    // a troca do aplicativo na tarefa é anterior à do Kommo
    assert.strictEqual(lista(id), 'deise');
  });
  await t.test('mudou no aplicativo depois do Kommo: vale o aplicativo, mesmo relendo o evento antigo', () => {
    const velho = { lead: 12, de: 'deise', para: 'renata', em: seg() - 60 };
    const id = tarefa(12, 'deise');
    doKommo(velho);
    assert.strictEqual(lista(id), 'renata');
    doApp(12, 'isis', 'renata');
    doKommo(velho);
    assert.strictEqual(guardada(12), 'isis,renata,renata');
    assert.strictEqual(lista(id), 'isis');
  });
  await t.test('gravação no Kommo falhou: o valor antigo de lá não desfaz a troca', () => {
    doApp(13, 'isis', 'renata');
    doKommo({ lead: 13, de: 'deise', para: 'renata', em: seg() - 3600 });
    assert.strictEqual(guardada(13), 'isis,renata,renata');
  });
  await t.test('evento da própria troca do aplicativo não apaga quem transferiu', () => {
    doApp(14, 'deise', 'renata');
    doKommo({ lead: 14, de: 'renata', para: 'deise', em: seg() + 2 });
    assert.strictEqual(guardada(14), 'deise,renata,renata');
  });
  await t.test('campo esvaziado no Kommo depois da troca: a troca deixa de valer', () => {
    doApp(15, 'isis', 'renata');
    doKommo({ lead: 15, de: 'isis', para: null, em: seg() + 2 });
    assert.strictEqual(guardada(15), '');
  });
  await t.test('campo esvaziado antes da troca: a troca continua', () => {
    doApp(16, 'isis', 'renata');
    doKommo({ lead: 16, de: 'renata', para: null, em: seg() - 30 });
    assert.strictEqual(guardada(16), 'isis,renata,renata');
  });
  await t.test('devolver pelo aplicativo a quem já teve, depois de uma mudança no Kommo', async () => {
    doApp(17, 'isis', 'renata');
    await espera(1100);
    doKommo({ lead: 17, de: 'isis', para: 'renata', em: Math.floor(seg()) });
    assert.strictEqual(guardada(17), 'renata,isis,kommo');
    await espera(1100);
    doApp(17, 'isis', 'renata');
    assert.strictEqual(guardada(17), 'isis,renata,renata');
    assert.throws(() => doApp(17, 'isis', 'isis'));
  });
  await t.test('transferir pelo cartão também guarda a hora da troca', () => {
    const id = tarefa(18, 'renata');
    sql(`select public.tarefas_mandar('chave-de-teste-renata', ${id}, 'deise', 'é paciente da casa')`);
    doKommo({ lead: 18, de: null, para: 'renata', em: seg() - 30 });
    assert.strictEqual(guardada(18), 'deise,renata,renata');
    assert.strictEqual(lista(id), 'deise');
  });
  await t.test('tarefa feita não muda de lista, e plano gravado depois da mudança prevalece', () => {
    const a = tarefa(19, 'renata'), b = tarefa(20, 'renata');
    sql(`update tarefas.tarefas set estado = 'feita' where id = ${a}; insert into tarefas.planos (data, pessoa, gravado_em) values (tarefas.hoje(), 'renata', now()) on conflict (data, pessoa) do update set gravado_em = now()`);
    doKommo({ lead: 19, de: 'renata', para: 'isis', em: seg() + 5 }, { lead: 20, de: 'renata', para: 'isis', em: seg() - 60 });
    assert.strictEqual(lista(a), 'renata'); assert.strictEqual(lista(b), 'renata');
  });
  await t.test('a leitura do Kommo só é chamada pelo servidor', () => {
    assert.strictEqual(sql(`select has_function_privilege('anon','public.tarefas_srv_responsavel_kommo(jsonb)','execute')`), 'f');
  });
});
