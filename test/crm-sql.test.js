// Roda as migrations do CRM (supabase/migrations) num Postgres em memória com o esquema auth simulado como no Supabase
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'

const MIGRATIONS = new URL('../supabase/migrations/', import.meta.url)
const ANA = '11111111-1111-4111-8111-111111111111' // admin da equipe
const BRUNO = '22222222-2222-4222-8222-222222222222' // membro
const CARLA = '33333333-3333-4333-8333-333333333333' // tem conta, mas não é da equipe
const DANI = '44444444-4444-4444-8444-444444444444' // membro desativado
const EDU = '55555555-5555-4555-8555-555555555555' // membro que só prospecta: Prospecção e Google Maps
const FABI = '66666666-6666-4666-8666-666666666666' // membro só com o Kanban
const GUI = '77777777-7777-4777-8777-777777777777' // membro da Empresa B
const HEL = '88888888-8888-4888-8888-888888888888' // cadastrado pela função usuarios
const TODAS = ['kanban', 'leads', 'prospeccao', 'buscas', 'clientes']
let db

// service_role é o papel da chave secreta (a função usuarios); como no Supabase, passa por cima da RLS
const AUTH_SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
`
const ARQUIVOS = readdirSync(MIGRATIONS).filter((n) => n.endsWith('.sql')).sort()
const migrar = async (banco, arquivos = ARQUIVOS) => {
  for (const f of arquivos) await banco.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'))
}
// as telas que o admin liberou para cada um (a carga entra direto, como dona das tabelas)
const liberar = (uid, telas) => db.query('insert into public.membro_telas (user_id, tela) select $1, unnest($2::text[])::public.tela', [uid, telas])

before(async () => {
  db = new PGlite()
  await db.exec(AUTH_SUPABASE)
  await migrar(db)
  for (const [id, email] of [[ANA, 'ana@x.com'], [BRUNO, 'bruno@x.com'], [CARLA, 'carla@x.com'], [DANI, 'dani@x.com'], [EDU, 'edu@x.com'], [FABI, 'fabi@x.com']]) await db.query('insert into auth.users values ($1, $2)', [id, email])
  await db.query(
    `insert into public.membros (user_id, email, nome, papel, ativo) values
      ($1, 'ana@x.com', 'Ana', 'admin', true), ($2, 'bruno@x.com', 'Bruno', 'membro', true), ($3, 'dani@x.com', 'Dani', 'membro', false),
      ($4, 'edu@x.com', 'Edu', 'membro', true), ($5, 'fabi@x.com', 'Fabi', 'membro', true)`,
    [ANA, BRUNO, DANI, EDU, FABI],
  )
  await liberar(BRUNO, TODAS)
  // desativado não abre nada, mesmo com telas liberadas
  await liberar(DANI, TODAS)
  await liberar(EDU, ['prospeccao', 'buscas'])
  await liberar(FABI, ['kanban'])
})

// executa como um usuário logado do Supabase (papel authenticated + sub do JWT)
async function comoEm(banco, uid, sql, params) {
  await banco.exec('set role authenticated')
  await banco.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  try {
    return (await banco.query(sql, params)).rows
  } finally {
    await banco.exec('reset role')
  }
}
const como = (uid, sql, params) => comoEm(db, uid, sql, params)
const novoLead = async (uid, campos = {}) => {
  const c = { nome: 'Empresa', ...campos }
  const cols = Object.keys(c)
  return (await como(uid, `insert into public.leads (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning *`, Object.values(c)))[0]
}

test('a equipe vê e trabalha os mesmos leads; quem está fora ou foi desativado não vê nada', async () => {
  const l = await novoLead(ANA, { nome: 'Clínica da Ana' })
  assert.equal(l.user_id, ANA)
  assert.equal(l.status, 'novo')
  assert.equal(l.origem, 'manual')
  assert.equal((await como(BRUNO, 'select * from public.leads where id = $1', [l.id])).length, 1)
  assert.equal((await como(BRUNO, `update public.leads set temperatura = 'quente' where id = $1 returning id`, [l.id])).length, 1)
  for (const fora of [CARLA, DANI]) {
    assert.equal((await como(fora, 'select * from public.leads where id = $1', [l.id])).length, 0)
    assert.equal((await como(fora, `update public.leads set nome = 'roubado' where id = $1 returning id`, [l.id])).length, 0)
    await assert.rejects(novoLead(fora, { nome: 'intruso' }), /row-level security/)
  }
})

test('não dá para criar lead em nome de outro nem trocar quem criou', async () => {
  await assert.rejects(como(ANA, `insert into public.leads (nome, user_id) values ('x', $1)`, [BRUNO]), /permission denied|row-level security/)
  const l = await novoLead(ANA)
  await assert.rejects(como(ANA, 'update public.leads set user_id = $1 where id = $2', [BRUNO, l.id]), /permission denied/)
  await assert.rejects(como(ANA, `update public.leads set created_at = now() where id = $1`, [l.id]), /permission denied/)
})

test('lead não é apagado de verdade; arquivar é preencher deleted_at', async () => {
  const l = await novoLead(ANA)
  await assert.rejects(como(ANA, 'delete from public.leads where id = $1', [l.id]), /permission denied/)
  await como(BRUNO, 'update public.leads set deleted_at = now() where id = $1', [l.id])
  assert.equal((await como(ANA, 'select * from public.leads_kanban where id = $1', [l.id])).length, 0)
  // arquivado não é mais editável
  assert.equal((await como(ANA, `update public.leads set nome = 'volta' where id = $1 returning id`, [l.id])).length, 0)
})

test('mudança de status entra sozinha no histórico, em nome de quem mudou, só quando muda', async () => {
  const l = await novoLead(ANA)
  await como(BRUNO, `update public.leads set status = 'proposta' where id = $1`, [l.id])
  await como(BRUNO, `update public.leads set status = 'proposta', observacoes = 'x' where id = $1`, [l.id])
  const h = await como(ANA, 'select tipo, descricao, user_id from public.atendimentos where lead_id = $1', [l.id])
  assert.deepEqual(h, [{ tipo: 'status', descricao: 'Status alterado de Novo para Proposta', user_id: BRUNO }])
  const [atual] = await como(ANA, 'select created_at, updated_at from public.leads where id = $1', [l.id])
  assert.ok(atual.updated_at > atual.created_at)
})

test('atendimento manual em qualquer lead da equipe, nunca forjando mudança de status', async () => {
  const l = await novoLead(ANA)
  const [a] = await como(BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'Falei com a dona') returning *`, [l.id])
  assert.equal(a.user_id, BRUNO)
  await assert.rejects(como(ANA, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'status', 'forjado')`, [l.id]), /row-level security/)
  await assert.rejects(como(CARLA, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'intruso')`, [l.id]), /row-level security/)
  assert.equal((await como(CARLA, 'select * from public.atendimentos where lead_id = $1', [l.id])).length, 0)
  await assert.rejects(como(ANA, `update public.atendimentos set descricao = 'editado' where id = $1`, [a.id]), /permission denied/)
  await assert.rejects(como(ANA, 'delete from public.atendimentos where id = $1', [a.id]), /permission denied/)
})

test('a mesma empresa não entra duas vezes na equipe, nem depois de arquivada', async () => {
  await novoLead(ANA, { nome: 'A', cnpj: '11111111000101', origem: 'receita' })
  await assert.rejects(novoLead(BRUNO, { nome: 'A de novo', cnpj: '11111111000101' }), (err) => err.code === '23505')
  // importação do Maps ignora o que já existe
  await novoLead(ANA, { nome: 'P', place_id: 'ChIJ1' })
  const r = await como(BRUNO, `insert into public.leads (nome, place_id) values ('P', 'ChIJ1'), ('Q', 'ChIJ2') on conflict (empresa_id, place_id) do nothing returning nome`)
  assert.deepEqual(r.map((x) => x.nome), ['Q'])
})

test('o banco recusa dado inválido', async () => {
  for (const campos of [{ nome: '' }, { site: 'javascript:alert(1)' }, { cnpj: '123' }, { emails: ['nao-e-email'] }, { avaliacao: 7 }, { nome: 'x'.repeat(201) }]) {
    await assert.rejects(novoLead(ANA, campos), (err) => err.code === '23514', JSON.stringify(campos))
  }
  assert.deepEqual((await novoLead(ANA, { emails: ['a@b.com.br'] })).emails, ['a@b.com.br'])
})

test('visitante sem login não lê nem grava', async () => {
  await db.exec('set role anon')
  try {
    await assert.rejects(db.query('select * from public.leads'), /permission denied/)
    await assert.rejects(db.query(`insert into public.leads (nome) values ('x')`), /permission denied/)
    await assert.rejects(db.query('select * from public.leads_kanban'), /permission denied/)
    await assert.rejects(db.query('select * from public.membros'), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

test('kanban traz o último contato sem contar mudança de status, para a equipe toda', async () => {
  const l = await novoLead(BRUNO, { nome: 'Kanban do Bruno' })
  await como(BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao, data) values ($1, 'whatsapp', 'oi', '2026-10-01T10:00:00Z')`, [l.id])
  await como(BRUNO, `update public.leads set status = 'contato' where id = $1`, [l.id])
  const [k] = await como(ANA, 'select status, ultimo_atendimento from public.leads_kanban where id = $1', [l.id])
  assert.equal(k.status, 'contato')
  assert.equal(new Date(k.ultimo_atendimento).toISOString(), '2026-10-01T10:00:00.000Z')
  assert.equal((await como(CARLA, 'select * from public.leads_kanban where id = $1', [l.id])).length, 0)
})

test('lista de leads ordena pelo último contato e o envio em lote por CNPJ ignora os repetidos', async () => {
  const a = await novoLead(ANA, { nome: 'Lista A', cnpj: '33333333000101', origem: 'receita' })
  await como(ANA, `insert into public.atendimentos (lead_id, tipo, descricao, data) values ($1, 'ligacao', 'oi', '2026-10-02T10:00:00Z')`, [a.id])
  const lote = await como(BRUNO, `insert into public.leads (nome, cnpj, origem) values ('Lista A de novo', '33333333000101', 'receita'), ('Lista B', '44444444000101', 'receita') on conflict (empresa_id, cnpj) do nothing returning nome`)
  assert.deepEqual(lote.map((l) => l.nome), ['Lista B'])
  const lista = await como(ANA, `select nome, origem, created_at, total_avaliacoes from public.leads_kanban where nome like 'Lista %' order by ultimo_atendimento asc nulls first`)
  assert.deepEqual(lista.map((l) => l.nome), ['Lista B', 'Lista A'])
  assert.ok(lista.every((l) => l.created_at && l.origem === 'receita'))
})

test('a equipe vê quem faz parte dela, mas ninguém se cadastra nem muda o próprio papel pelo app', async () => {
  const nomes = (await como(BRUNO, 'select nome from public.membros order by nome')).map((m) => m.nome)
  assert.deepEqual(nomes, ['Ana', 'Bruno', 'Dani', 'Edu', 'Fabi'])
  // a lista de usuários mostra quem ainda não fez o primeiro acesso
  assert.equal((await como(ANA, 'select ativado_em from public.membros where user_id = $1', [BRUNO]))[0].ativado_em, null)
  await assert.rejects(como(BRUNO, 'update public.membros set ativado_em = now() where user_id = $1', [BRUNO]), /permission denied/)
  assert.equal((await como(CARLA, 'select nome from public.membros')).length, 0)
  // desativado ainda enxerga a própria linha, para a tela explicar por que está sem acesso
  assert.deepEqual((await como(DANI, 'select nome, ativo from public.membros')), [{ nome: 'Dani', ativo: false }])
  await assert.rejects(como(CARLA, `insert into public.membros (user_id, email, nome) values ($1, 'carla@x.com', 'Carla')`, [CARLA]), /permission denied/)
  await assert.rejects(como(BRUNO, `update public.membros set papel = 'admin' where user_id = $1`, [BRUNO]), /permission denied/)
})

test('conta que criou leads não pode ser apagada: desativa-se o membro', async () => {
  await novoLead(BRUNO, { nome: 'Do Bruno' })
  // 23001 = restrict_violation
  await assert.rejects(db.query('delete from auth.users where id = $1', [BRUNO]), (err) => err.code === '23001')
})

test('quem já tinha conta quando a equipe foi criada vira admin', async () => {
  const banco = new PGlite()
  await banco.exec(AUTH_SUPABASE)
  // a primeira migration já cria tabelas ligadas a auth.users; a conta existe antes da migration da equipe
  await banco.query(`insert into auth.users values ($1, 'dono@exemplo.com')`, [ANA])
  await migrar(banco)
  assert.deepEqual((await banco.query('select nome, papel, ativo from public.membros')).rows, [{ nome: 'dono', papel: 'admin', ativo: true }])
  // quem já entrava com senha conta como primeiro acesso feito
  assert.ok((await banco.query('select ativado_em from public.membros')).rows[0].ativado_em)
})

// ---------- Painel gerencial ----------
// Banco próprio, porque os números somam tudo o que existe nele. O período fica em setembro de 2026 (8 a 14, horário de São Paulo);
// os leads parados contam a partir de agora. O cenário entra direto, como dona das tabelas, para escolher as datas.
const PERIODO = ['2026-09-08T03:00:00Z', '2026-09-15T02:59:59Z']
const L = (n) => `aaaaaaaa-0000-4000-8000-00000000000${n}`
let bancoPainel
const painelPronto = () => (bancoPainel ??= montarPainel())
async function montarPainel() {
  const b = new PGlite()
  await b.exec(AUTH_SUPABASE)
  await migrar(b)
  for (const [id, email] of [[ANA, 'ana@x.com'], [BRUNO, 'bruno@x.com'], [CARLA, 'carla@x.com'], [DANI, 'dani@x.com']]) await b.query('insert into auth.users values ($1, $2)', [id, email])
  await b.query(`insert into public.membros (user_id, email, nome, papel, ativo) values ($1, 'ana@x.com', 'Ana', 'admin', true), ($2, 'bruno@x.com', 'Bruno', 'membro', true), ($3, 'dani@x.com', 'Dani', 'membro', false)`, [ANA, BRUNO, DANI])
  await b.query(
    `insert into public.leads (id, user_id, nome, status, temperatura, origem, place_id, cnpj, created_at, deleted_at) values
      ($1, $7, 'Lead Um', 'ganho', null, 'maps', 'p1', null, '2026-09-08T12:00:00Z', null),
      ($2, $7, 'Lead Dois', 'perdido', null, 'receita', null, '55555555000101', '2026-09-09T12:00:00Z', null),
      ($3, $7, 'Lead Três', 'novo', 'quente', 'manual', null, null, '2026-09-10T12:00:00Z', null),
      ($4, $7, 'Lead Quatro', 'contato', null, 'maps', 'p2', null, '2026-09-02T12:00:00Z', null),
      ($5, $7, 'Lead Arquivado', 'novo', null, 'manual', null, null, '2026-09-09T12:00:00Z', '2026-09-10T12:00:00Z'),
      ($6, $7, 'Lead Recente', 'qualificado', null, 'manual', null, null, now() - interval '3 days', null)`,
    [L(1), L(2), L(3), L(4), L(5), L(6), ANA],
  )
  // histórico de etapas no formato que o trigger grava, e os contatos registrados na ficha
  await b.query(
    `insert into public.atendimentos (lead_id, user_id, tipo, descricao, data) values
      ($1, $6, 'status', 'Status alterado de Novo para Em contato', '2026-09-09T12:00:00Z'),
      ($1, $6, 'status', 'Status alterado de Em contato para Proposta', '2026-09-10T12:00:00Z'),
      ($1, $6, 'status', 'Status alterado de Proposta para Ganho', '2026-09-12T12:00:00Z'),
      ($2, $6, 'status', 'Status alterado de Novo para Em contato', '2026-09-10T13:00:00Z'),
      ($2, $6, 'status', 'Status alterado de Em contato para Perdido', '2026-09-13T12:00:00Z'),
      ($3, $6, 'status', 'Status alterado de Novo para Em contato', '2026-09-03T12:00:00Z'),
      ($1, $6, 'ligacao', 'oi', '2026-09-08T15:00:00Z'),
      ($1, $6, 'whatsapp', 'oi', '2026-09-12T01:30:00Z'),
      ($2, $6, 'email', 'oi', '2026-09-10T18:00:00Z'),
      ($3, $6, 'ligacao', 'oi', '2026-09-03T13:00:00Z'),
      ($4, $6, 'visita', 'oi', '2026-09-09T14:00:00Z'),
      ($5, $6, 'outro', 'oi', now() - interval '1 day')`,
    [L(1), L(2), L(4), L(5), L(6), BRUNO],
  )
  // p1 aparece em dois segmentos da mesma busca; p4 foi excluída
  await b.exec(
    `insert into public.maps_lugares (place_id, segmento, local_busca, nome, endereco, telefone, avaliacao, created_at, deleted_at) values
      ('p1', 'Transportadora', 'Lapa', 'Lead Um', 'R. A, 1', '(11) 3333-0001', 4.5, '2026-08-01T12:00:00Z', null),
      ('p1', 'Logística', 'Lapa', 'Lead Um', 'R. A, 1', '(11) 3333-0001', 4.5, '2026-08-01T12:00:00Z', null),
      ('p2', 'Transportadora', 'Osasco', 'Lead Quatro', 'R. B, 2', '(11) 3333-0002', 4.0, '2026-08-01T12:00:00Z', null),
      ('p3', 'Padaria', 'Lapa', 'Padaria Três', 'R. C, 3', '(11) 3333-0003', 4.8, '2026-09-10T12:00:00Z', null),
      ('p4', 'Padaria', 'Osasco', 'Padaria Fechada', 'R. D, 4', '(11) 3333-0004', 3.0, '2026-08-01T12:00:00Z', '2026-08-02T12:00:00Z');
     insert into public.clientes_ativos (nome, deleted_at) values ('Cliente Ativo', null), ('Cliente Tirado', now());`,
  )
  return b
}
async function painelComo(uid, de, ate) {
  const b = await painelPronto()
  await b.exec('set role authenticated')
  await b.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  try {
    return (await b.query('select public.painel_gerencial($1, $2) as p', [de, ate])).rows[0].p
  } finally {
    await b.exec('reset role')
  }
}
const porChave = (linhas, chave, valor) => Object.fromEntries(linhas.map((l) => [l[chave], l[valor]]))

test('Painel: números do período contra o período anterior, sem contar mudança de etapa como contato nem lead arquivado', async () => {
  const p = await painelComo(ANA, ...PERIODO)
  assert.equal(p.periodo.unidade, 'day')
  assert.equal(p.periodo.compara, true)
  // o Lead Arquivado saiu no dia 10; os contatos caíram em 4 dias diferentes (no anterior, num só)
  assert.deepEqual(p.atual, { contatos: 4, leads_novos: 3, avancos: 4, ganhos: 1, perdidos: 1, empresas_novas: 1, arquivados: 1, dias_com_contato: 4 })
  assert.deepEqual(p.anterior, { contatos: 1, leads_novos: 1, avancos: 1, ganhos: 0, perdidos: 0, empresas_novas: 0, arquivados: 0, dias_com_contato: 1 })
  // dos 3 leads do período, 2 tiveram contato (3 h e 30 h depois de entrar) e 1 ainda não
  assert.deepEqual(p.primeiro_contato, { leads: 3, com_contato: 2, sem_contato: 1, mediana_horas: 16.5 })
  assert.deepEqual(porChave(p.tipos, 'tipo', 'total'), { email: 1, ligacao: 1, visita: 1, whatsapp: 1 })
})

test('Painel: funil dos leads que entraram no período conta quem chegou pelo menos até cada etapa', async () => {
  const { funil, origens } = await painelComo(ANA, ...PERIODO)
  // o Lead Um pulou Qualificado e Negociação, mas chegou ao Ganho: conta em todas as etapas até lá
  assert.deepEqual(porChave(funil.etapas, 'status', 'leads'), { novo: 3, contato: 2, qualificado: 1, proposta: 1, negociacao: 1, ganho: 1 })
  assert.deepEqual(funil.etapas.map((e) => e.status), ['novo', 'contato', 'qualificado', 'proposta', 'negociacao', 'ganho'])
  assert.equal(funil.perdidos, 1)
  assert.equal(funil.em_aberto, 1)
  const o = Object.fromEntries(origens.map(({ origem, ...resto }) => [origem, resto]))
  assert.deepEqual(o, {
    maps: { leads: 1, com_contato: 1, qualificados: 1, ganhos: 1, perdidos: 0 },
    receita: { leads: 1, com_contato: 1, qualificados: 0, ganhos: 0, perdidos: 1 },
    manual: { leads: 1, com_contato: 0, qualificados: 0, ganhos: 0, perdidos: 0 },
  })
})

test('Painel: série por dia no horário de São Paulo, com os dias vazios no lugar', async () => {
  const { serie } = await painelComo(ANA, ...PERIODO)
  assert.deepEqual(serie.map((s) => s.inicio), ['2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11', '2026-09-12', '2026-09-13', '2026-09-14'])
  // o WhatsApp das 01:30 UTC do dia 12 foi às 22:30 do dia 11 em São Paulo
  assert.deepEqual(serie.map((s) => s.contatos), [1, 1, 1, 1, 0, 0, 0])
  assert.deepEqual(serie.map((s) => s.leads), [1, 1, 1, 0, 0, 0, 0])
  assert.deepEqual(serie.map((s) => s.ganhos), [0, 0, 0, 0, 1, 0, 0])
})

test('Painel: situação de hoje, com os leads em andamento parados há mais de 7 dias sem contato', async () => {
  const { hoje } = await painelComo(ANA, ...PERIODO)
  assert.deepEqual(porChave(hoje.etapas, 'status', 'leads'), { novo: 1, contato: 1, qualificado: 1, ganho: 1, perdido: 1 })
  assert.deepEqual(hoje.parados.faixas, { ate_7: 1, de_8_a_14: 0, de_15_a_30: 0, mais_de_30: 2 })
  // o mais antigo primeiro; quem nunca teve contato conta desde que entrou
  assert.deepEqual(hoje.parados.lista.map((l) => [l.id, l.nome, l.status, l.temperatura, l.nunca]), [
    [L(4), 'Lead Quatro', 'contato', null, false],
    [L(3), 'Lead Três', 'novo', 'quente', true],
  ])
  assert.ok(hoje.parados.lista.every((l) => l.dias > 30))
  assert.deepEqual(porChave(hoje.temperatura, 'temperatura', 'leads'), { quente: 1, null: 2 })
  assert.equal(hoje.clientes_ativos, 1)
  assert.equal(hoje.arquivados, 1)
  assert.equal(hoje.empresas, 3)
  assert.equal(hoje.empresas_lead, 2)
})

test('Painel: segmentos e locais de busca do Google Maps, com quantas empresas viraram lead e quantas foram ganhas', async () => {
  const { segmentos, regioes } = await painelComo(ANA, ...PERIODO)
  assert.deepEqual(segmentos, [
    { segmento: 'Transportadora', empresas: 2, leads: 2, ganhos: 1 },
    { segmento: 'Logística', empresas: 1, leads: 1, ganhos: 1 },
    { segmento: 'Padaria', empresas: 1, leads: 0, ganhos: 0 },
  ])
  assert.deepEqual(regioes, [
    { local_busca: 'Lapa', empresas: 2, leads: 1, ganhos: 1 },
    { local_busca: 'Osasco', empresas: 1, leads: 1, ganhos: 0 },
  ])
})

test('Painel: etapas desde o começo, tempo em cada etapa e o ciclo até o ganho', async () => {
  const { pipeline, tempo_etapas, ciclo } = await painelComo(ANA, ...PERIODO)
  // todos os leads que não foram arquivados, de qualquer data: o Lead Recente entrou direto em Qualificado
  assert.deepEqual(porChave(pipeline, 'status', 'chegaram'), { novo: 5, contato: 4, qualificado: 2, proposta: 1, negociacao: 1, ganho: 1 })
  // passagens que terminaram no período: Novo (1 dia e 25 h), Em contato (1 dia e 71 h) e Proposta (2 dias)
  const t = Object.fromEntries(tempo_etapas.map(({ status, ...r }) => [status, r]))
  assert.deepEqual(Object.keys(t), ['novo', 'contato', 'qualificado', 'proposta', 'negociacao'])
  assert.deepEqual([t.novo.saidas, t.novo.mediana_dias, t.contato.saidas, t.contato.mediana_dias, t.proposta.saidas, t.proposta.mediana_dias], [2, 1, 2, 2, 1, 2])
  assert.deepEqual([t.qualificado.saidas, t.qualificado.mediana_dias, t.negociacao.saidas], [0, null, 0])
  // quem está na etapa agora e há quanto tempo (o Lead Recente está em Qualificado há 3 dias)
  assert.deepEqual([t.novo.agora, t.contato.agora, t.qualificado.agora, t.proposta.agora, t.proposta.mediana_agora_dias], [1, 1, 1, 0, null])
  assert.ok(Math.abs(t.qualificado.mediana_agora_dias - 3) < 0.2)
  // o Lead Um entrou no dia 8 ao meio-dia e foi ganho no dia 12 ao meio-dia, com 2 contatos antes
  assert.deepEqual(ciclo, { ganhos: 1, mediana_dias: 4, mediana_contatos: 2 })
})

test('Painel: ritmo por dia da semana e hora, temperatura por etapa, território e o funil do Google Maps', async () => {
  const p = await painelComo(ANA, ...PERIODO)
  // dia da semana de 1 (segunda) a 7 (domingo) e hora, no horário de São Paulo (UTC-3, sem horário de verão)
  const celula = (iso) => {
    const d = new Date(Date.parse(iso) - 3 * 3600e3)
    return `${d.getUTCDay() || 7}-${d.getUTCHours()}`
  }
  const esperado = Object.fromEntries(['2026-09-08T15:00:00Z', '2026-09-09T14:00:00Z', '2026-09-10T18:00:00Z', '2026-09-12T01:30:00Z'].map((iso) => [celula(iso), 1]))
  assert.deepEqual(Object.fromEntries(p.ritmo.map((c) => [`${c.dia}-${c.hora}`, c.contatos])), esperado)
  // temperatura por etapa, dos leads não arquivados
  assert.deepEqual(Object.fromEntries(p.temperaturas.map((t) => [`${t.temperatura}/${t.status}`, t.leads])), {
    'quente/novo': 1,
    'null/contato': 1,
    'null/qualificado': 1,
    'null/ganho': 1,
    'null/perdido': 1,
  })
  assert.deepEqual(p.territorio, [
    { segmento: 'Logística', local_busca: 'Lapa', empresas: 1, leads: 1 },
    { segmento: 'Padaria', local_busca: 'Lapa', empresas: 1, leads: 0 },
    { segmento: 'Transportadora', local_busca: 'Lapa', empresas: 1, leads: 1 },
    { segmento: 'Transportadora', local_busca: 'Osasco', empresas: 1, leads: 1 },
  ])
  // das 3 empresas encontradas, 2 viraram lead, as 2 tiveram contato, 1 chegou a Qualificado e 1 foi ganha
  assert.deepEqual(p.garimpo, { empresas: 3, viraram_lead: 2, com_contato: 2, qualificados: 1, ganhos: 1 })
})

test('Painel: sem período escolhido vai desde o começo e não compara', async () => {
  const p = await painelComo(ANA, null, null)
  assert.equal(p.periodo.compara, false)
  assert.equal(p.anterior, null)
  assert.equal(p.atual.leads_novos, 5)
  assert.equal(p.atual.contatos, 6)
  // começa no registro mais antigo (a empresa de agosto): até uns 6 meses a série vai por semana, depois por mês
  const dias = (Date.now() - Date.parse('2026-08-01T12:00:00Z')) / 864e5
  assert.equal(p.periodo.unidade, dias <= 190 ? 'week' : 'month')
  assert.equal(p.periodo.de.slice(0, 10), '2026-08-01')
})

test('Painel: abre para todo membro ativo, mesmo sem nenhuma tela marcada; desativado e quem está fora recebem null', async () => {
  const b = await painelPronto()
  // Bruno é membro ativo sem tela nenhuma marcada: vê os números de todos os leads, que a RLS não deixa ele ler direto
  assert.deepEqual((await painelComo(BRUNO, ...PERIODO)).atual, (await painelComo(ANA, ...PERIODO)).atual)
  const comoNoPainel = async (uid, sql) => {
    await b.exec('set role authenticated')
    await b.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
    try {
      return (await b.query(sql)).rows
    } finally {
      await b.exec('reset role')
    }
  }
  assert.equal((await comoNoPainel(BRUNO, 'select id from public.leads')).length, 0)
  // o site decide as abas por minhas_telas: o Painel entra para todo membro ativo
  assert.deepEqual((await comoNoPainel(BRUNO, 'select public.minhas_telas() as t'))[0].t, ['painel'])
  for (const fora of [CARLA, DANI]) {
    assert.equal(await painelComo(fora, ...PERIODO), null)
    assert.deepEqual((await comoNoPainel(fora, 'select public.minhas_telas() as t'))[0].t, [])
  }
  // desativado não abre nem com o Painel marcado em membro_telas (linhas antigas ficam sem efeito)
  await b.query(`insert into public.membro_telas (user_id, tela) values ($1, 'painel')`, [DANI])
  try {
    assert.equal(await painelComo(DANI, ...PERIODO), null)
  } finally {
    await b.query('delete from public.membro_telas where user_id = $1', [DANI])
  }
  await b.exec('set role anon')
  try {
    await assert.rejects(b.query('select public.painel_gerencial(null, null)'), /permission denied/)
  } finally {
    await b.exec('reset role')
  }
})

test('Painel: lê as etapas do histórico que o trigger grava de verdade', async () => {
  const b = await painelPronto()
  const antes = new Date(Date.now() - 60_000).toISOString()
  await b.exec('set role authenticated')
  // a administradora abre todas as telas, então cria e move o lead pelo caminho normal, com RLS
  await b.query(`select set_config('request.jwt.claim.sub', $1, false)`, [ANA])
  try {
    const [{ id }] = (await b.query(`insert into public.leads (nome) values ('Lead do Trigger') returning id`)).rows
    await b.query(`update public.leads set status = 'qualificado' where id = $1`, [id])
    await b.query(`update public.leads set status = 'ganho' where id = $1`, [id])
  } finally {
    await b.exec('reset role')
  }
  const p = await painelComo(ANA, antes, null)
  assert.deepEqual([p.atual.leads_novos, p.atual.avancos, p.atual.ganhos, p.atual.contatos], [1, 2, 1, 0])
  assert.deepEqual(porChave(p.funil.etapas, 'status', 'leads'), { novo: 1, contato: 1, qualificado: 1, proposta: 1, negociacao: 1, ganho: 1 })
})

test('Painel: contato excluído do histórico sai das contas', async () => {
  const b = await painelPronto()
  const [{ id }] = (await b.query(`select id from public.atendimentos where lead_id = $1 and tipo = 'ligacao'`, [L(1)])).rows
  await b.exec('set role authenticated')
  await b.query(`select set_config('request.jwt.claim.sub', $1, false)`, [ANA])
  try {
    await b.query('select public.excluir_atendimento($1)', [id])
  } finally {
    await b.exec('reset role')
  }
  const p = await painelComo(ANA, ...PERIODO)
  // eram 4 contatos no período; a ligação do Lead Um (dia 8) saiu, e com ela o dia com contato
  assert.deepEqual([p.atual.contatos, p.atual.dias_com_contato], [3, 3])
  assert.equal(p.tipos.find((t) => t.tipo === 'ligacao'), undefined)
})

// ---------- Google Maps no CRM online ----------
// a carga roda no SQL Editor (sem RLS): aqui ela entra direto, como dona das tabelas
const lugarMaps = (placeId, nome, extra = {}) => {
  const c = { place_id: placeId, segmento: 'Transportadora', servico: 'PCMSO', local_busca: 'Lapa, São Paulo - SP', nome, categoria: 'Serviço de transporte', endereco: 'R. A, 1 - Lapa, São Paulo - SP, 05075-000', telefone: '(11) 3333-4444', avaliacao: 4.5, latitude: -23.52, longitude: -46.7, ...extra }
  const cols = Object.keys(c)
  return db.query(
    `insert into public.maps_lugares (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})
     on conflict (empresa_id, place_id, segmento, local_busca) do update set nome = excluded.nome`,
    Object.values(c),
  )
}

test('Google Maps no CRM online: a equipe vê as empresas por local e segmento, e quais já estão no kanban', async () => {
  await lugarMaps('0xmaps1:0x1', 'Trans A')
  await lugarMaps('0xmaps2:0x2', 'Trans B')
  await novoLead(ANA, { nome: 'Trans A', place_id: '0xmaps1:0x1', origem: 'maps' })
  const grupos = await como(BRUNO, `select segmento, encontrados, enviados from public.maps_grupos where local_busca = 'Lapa, São Paulo - SP'`)
  assert.deepEqual(grupos, [{ segmento: 'Transportadora', encontrados: 2, enviados: 1 }])
  const empresas = await como(BRUNO, `select nome, enviado from public.maps_empresas where local_busca = 'Lapa, São Paulo - SP' order by nome`)
  assert.deepEqual(empresas, [
    { nome: 'Trans A', enviado: true },
    { nome: 'Trans B', enviado: false },
  ])
  for (const fora of [CARLA, DANI]) {
    assert.equal((await como(fora, 'select * from public.maps_empresas')).length, 0)
    assert.equal((await como(fora, 'select * from public.maps_grupos')).length, 0)
  }
})

// o que o site manda ao guardar uma busca do PC: upsert do PostgREST, que regrava todas as colunas enviadas
const guardarDaBusca = (uid, extra = {}) => {
  const c = { place_id: '0xbusca1:0x1', segmento: 'Veterinário', local_busca: 'Centro, Guarulhos', nome: 'Vet A', categoria: 'Veterinário', endereco: 'R. B, 2', telefone: '(11) 2222-3333', site: null, avaliacao: 4.9, total_avaliacoes: 247, latitude: -23.4, longitude: -46.5, link_maps: null, deleted_at: null, ...extra }
  const cols = Object.keys(c)
  return como(
    uid,
    `insert into public.maps_lugares (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')})
     on conflict (empresa_id, place_id, segmento, local_busca) do update set ${cols.map((k) => `${k} = excluded.${k}`).join(', ')} returning nome`,
    Object.values(c),
  )
}
const daBusca = (uid) => como(uid, `select nome from public.maps_empresas where local_busca = 'Centro, Guarulhos' order by nome`)

test('Google Maps no CRM online: a equipe guarda o resultado de uma busca do PC e exclui a busca inteira', async () => {
  const inicio = new Date(Date.now() - 1000).toISOString() // a busca do PC terminou antes de ser guardada
  await guardarDaBusca(BRUNO)
  await guardarDaBusca(BRUNO, { place_id: '0xbusca2:0x2', nome: 'Vet B' })
  // a mesma busca de novo atualiza, sem duplicar
  await guardarDaBusca(ANA, { nome: 'Vet A (novo nome)' })
  assert.deepEqual(await daBusca(ANA), [{ nome: 'Vet A (novo nome)' }, { nome: 'Vet B' }])
  const [grupo] = await como(ANA, `select segmento, encontrados, ultima from public.maps_grupos where local_busca = 'Centro, Guarulhos'`)
  assert.equal(grupo.segmento, 'Veterinário')
  assert.equal(grupo.encontrados, 2)
  assert.ok(grupo.ultima instanceof Date)

  // excluir a busca é preencher deleted_at nas empresas dela; o lead que já foi para o kanban não é tocado
  const excluir = `update public.maps_lugares set deleted_at = now() where segmento = 'Veterinário' and local_busca = 'Centro, Guarulhos' and deleted_at is null returning id`
  assert.equal((await como(ANA, excluir)).length, 2)
  assert.deepEqual(await daBusca(BRUNO), [])
  // a busca excluída continua contando como guardada: o site não grava de novo a busca que o PC ainda mostra
  const jaGuardada = `select 1 from public.maps_lugares where segmento = 'Veterinário' and local_busca = 'Centro, Guarulhos' and updated_at >= $1 limit 1`
  assert.equal((await como(BRUNO, jaGuardada, [inicio])).length, 1)
  assert.equal((await como(BRUNO, jaGuardada, [new Date(Date.now() + 60_000).toISOString()])).length, 0)
  // repetir a busca traz a empresa de volta
  await guardarDaBusca(BRUNO)
  assert.deepEqual(await daBusca(ANA), [{ nome: 'Vet A' }])
})

test('Google Maps no CRM online: quem está fora da equipe não grava; ninguém apaga de verdade nem mexe nas datas', async () => {
  for (const fora of [CARLA, DANI]) {
    await assert.rejects(guardarDaBusca(fora, { place_id: '0xfora:0x1' }), /row-level security/)
    assert.equal((await como(fora, 'update public.maps_lugares set deleted_at = now() returning id')).length, 0)
  }
  await assert.rejects(como(ANA, 'delete from public.maps_lugares'), /permission denied/)
  await assert.rejects(como(ANA, 'update public.maps_lugares set created_at = now()'), /permission denied/)
  await assert.rejects(guardarDaBusca(ANA, { place_id: '0xinvalida:0x1', telefone: null }), /telefone/)
  await db.exec('set role anon')
  try {
    await assert.rejects(db.query('select * from public.maps_empresas'), /permission denied/)
    await assert.rejects(db.query(`insert into public.maps_lugares (place_id, segmento, local_busca, nome, endereco, telefone, avaliacao) values ('0xanon:0x1', 'S', 'L', 'N', 'E', 'T', 3)`), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

test('Google Maps no CRM online: só entra empresa com endereço, telefone e nota, e a carga roda de novo sem duplicar', async () => {
  for (const falta of ['endereco', 'telefone', 'avaliacao']) await assert.rejects(lugarMaps(`0xmaps-${falta}:0x9`, 'Incompleta', { [falta]: null }), new RegExp(falta))
  await lugarMaps('0xmaps4:0x4', 'Primeira carga')
  await lugarMaps('0xmaps4:0x4', 'Segunda carga')
  assert.deepEqual((await db.query(`select nome from public.maps_lugares where place_id = '0xmaps4:0x4'`)).rows, [{ nome: 'Segunda carga' }])
})

// ---------- clientes ativos (nomes inventados: o repositório é público) ----------
const clientesAtivos = async (uid) => (await como(uid, 'select nome from public.clientes_ativos where deleted_at is null order by nome')).map((c) => c.nome)

test('Clientes ativos: a equipe vê, cadastra e tira; quem está fora não vê nem grava', async () => {
  await como(ANA, `insert into public.clientes_ativos (nome) values ('Metalúrgica Faísca Ltda')`)
  assert.deepEqual(await clientesAtivos(BRUNO), ['Metalúrgica Faísca Ltda'])
  const [{ id }] = await como(BRUNO, `insert into public.clientes_ativos (nome) values ('Padaria Trigo Fino') returning id`)
  assert.equal((await como(BRUNO, 'update public.clientes_ativos set deleted_at = now() where id = $1 returning id', [id])).length, 1)
  assert.deepEqual(await clientesAtivos(ANA), ['Metalúrgica Faísca Ltda'])
  for (const fora of [CARLA, DANI]) {
    assert.deepEqual(await clientesAtivos(fora), [])
    await assert.rejects(como(fora, `insert into public.clientes_ativos (nome) values ('intruso')`), /row-level security/)
    assert.equal((await como(fora, 'update public.clientes_ativos set deleted_at = now() returning id')).length, 0)
  }
  await assert.rejects(como(ANA, 'delete from public.clientes_ativos'), /permission denied/)
  await assert.rejects(como(ANA, 'update public.clientes_ativos set created_at = now()'), /permission denied/)
  await db.exec('set role anon')
  try {
    await assert.rejects(db.query('select * from public.clientes_ativos'), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

test('Clientes ativos: o mesmo nome não entra duas vezes na lista, mas volta depois de tirado; a carga roda de novo sem duplicar', async () => {
  await como(ANA, `insert into public.clientes_ativos (nome) values ('Transportes Vento Sul Ltda')`)
  await assert.rejects(como(BRUNO, `insert into public.clientes_ativos (nome) values ('  transportes vento sul ltda ')`), /clientes_ativos_nome_unico/)
  await como(ANA, `update public.clientes_ativos set deleted_at = now() where nome = 'Transportes Vento Sul Ltda'`)
  await como(BRUNO, `insert into public.clientes_ativos (nome) values ('Transportes Vento Sul Ltda')`)
  assert.equal((await clientesAtivos(ANA)).filter((n) => n === 'Transportes Vento Sul Ltda').length, 1)
  const carga = `insert into public.clientes_ativos (nome) values ('Construtora Pedra Lisa Ltda'), ('Transportes Vento Sul Ltda')
    on conflict (empresa_id, lower(btrim(nome))) where deleted_at is null do nothing`
  await db.exec(carga)
  await db.exec(carga)
  assert.equal((await clientesAtivos(ANA)).filter((n) => n === 'Construtora Pedra Lisa Ltda').length, 1)
  await assert.rejects(como(ANA, `insert into public.clientes_ativos (nome) values ('   ')`), /check/)
})

// ---------- acessos: quais telas cada pessoa abre ----------
const minhasTelas = async (uid) => (await como(uid, 'select public.minhas_telas() as t'))[0].t

test('Acessos: cada membro abre só as telas liberadas, mais o Painel, que abre para todos; administrador abre todas', async () => {
  assert.deepEqual(await minhasTelas(ANA), [...TODAS, 'painel'])
  assert.deepEqual(await minhasTelas(BRUNO), [...TODAS, 'painel'])
  assert.deepEqual(await minhasTelas(EDU), ['prospeccao', 'buscas', 'painel'])
  assert.deepEqual(await minhasTelas(FABI), ['kanban', 'painel'])
  // fora da equipe e desativado (mesmo com telas liberadas) não abrem nada
  assert.deepEqual(await minhasTelas(CARLA), [])
  assert.deepEqual(await minhasTelas(DANI), [])
  await db.exec('set role anon')
  try {
    await assert.rejects(db.query('select public.minhas_telas()'), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

test('Acessos: sem Kanban e sem Leads o banco não mostra os leads nem o histórico; quem prospecta manda para o kanban e vê só o que mandou', async () => {
  const daAna = await novoLead(ANA, { nome: 'Lead da Ana', place_id: '0xacesso1:0x1' })
  await como(ANA, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'oi')`, [daAna.id])
  assert.equal((await como(EDU, 'select * from public.leads where id = $1', [daAna.id])).length, 0)
  assert.equal((await como(EDU, 'select * from public.leads_kanban where id = $1', [daAna.id])).length, 0)
  assert.equal((await como(EDU, 'select * from public.atendimentos where lead_id = $1', [daAna.id])).length, 0)
  assert.equal((await como(EDU, `update public.leads set nome = 'x' where id = $1 returning id`, [daAna.id])).length, 0)
  // o envio em lote da Prospecção e do Google Maps: o repetido o banco ignora, o novo volta para contar
  const lote = await como(EDU, `insert into public.leads (nome, place_id, origem) values ('Repetido', '0xacesso1:0x1', 'maps'), ('Novo do Edu', '0xacesso2:0x2', 'maps') on conflict (empresa_id, place_id) do nothing returning id, nome`)
  assert.deepEqual(lote.map((l) => l.nome), ['Novo do Edu'])
  assert.equal((await como(EDU, 'select * from public.leads where id = $1', [lote[0].id])).length, 1)
  // mas não trabalha o lead: editar e registrar atendimento são do Kanban e da aba Leads
  assert.equal((await como(EDU, `update public.leads set status = 'contato' where id = $1 returning id`, [lote[0].id])).length, 0)
  await assert.rejects(como(EDU, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'oi')`, [lote[0].id]), /row-level security/)
  // quem só tem o Kanban trabalha os leads da equipe
  assert.equal((await como(FABI, `update public.leads set temperatura = 'quente' where id = $1 returning id`, [daAna.id])).length, 1)
  assert.equal((await como(FABI, 'select * from public.atendimentos where lead_id = $1', [daAna.id])).length, 1)
})

test('Acessos: Google Maps e Clientes ativos só abrem para quem tem a tela', async () => {
  await lugarMaps('0xacesso3:0x3', 'Empresa do mapa')
  await como(ANA, `insert into public.clientes_ativos (nome) values ('Cliente Acesso Ltda')`)
  // quem prospecta vê o mapa e a lista de clientes (para esconder quem já é cliente), mas não mexe na lista
  assert.ok((await como(EDU, 'select * from public.maps_empresas')).length > 0)
  assert.ok((await clientesAtivos(EDU)).includes('Cliente Acesso Ltda'))
  await assert.rejects(como(EDU, `insert into public.clientes_ativos (nome) values ('Outro')`), /row-level security/)
  assert.equal((await como(EDU, 'update public.clientes_ativos set deleted_at = now() returning id')).length, 0)
  // só com o Kanban, nem mapa nem clientes
  assert.equal((await como(FABI, 'select * from public.maps_lugares')).length, 0)
  assert.equal((await como(FABI, 'select * from public.maps_grupos')).length, 0)
  assert.deepEqual(await clientesAtivos(FABI), [])
})

test('Acessos: só quem abre o Google Maps guarda e exclui as buscas do PC no mapa', async () => {
  const local = { local_busca: 'Acesso, Osasco' }
  const excluir = `update public.maps_lugares set deleted_at = now() where local_busca = 'Acesso, Osasco' and deleted_at is null returning id`
  const ativas = async () => (await db.query(`select id from public.maps_lugares where local_busca = 'Acesso, Osasco' and deleted_at is null`)).rows.length
  assert.deepEqual(await guardarDaBusca(EDU, { ...local, place_id: '0xacesso4:0x4' }), [{ nome: 'Vet A' }])
  // só com o Kanban: não guarda nem exclui, nem com o comando que não lê nada de volta (esse não passa pela regra de leitura)
  await assert.rejects(como(FABI, `insert into public.maps_lugares (place_id, segmento, local_busca, nome, endereco, telefone, avaliacao) values ('0xacesso5:0x5', 'S', 'Acesso, Osasco', 'N', 'E', 'T', 3)`), /row-level security/)
  await assert.rejects(guardarDaBusca(FABI, { ...local, place_id: '0xacesso4:0x4', nome: 'Trocado' }), /row-level security/)
  await como(FABI, 'update public.maps_lugares set deleted_at = now()')
  assert.equal(await ativas(), 1)
  assert.equal((await como(FABI, excluir)).length, 0)
  assert.equal((await como(EDU, excluir)).length, 1)
  assert.equal(await ativas(), 0)
})

test('Acessos: só o administrador muda as telas de alguém; cada um vê só as próprias', async () => {
  // a tela Clientes ativos mostra o que cada cliente esconde no mapa: ela também lê as empresas do mapa
  await como(ANA, `insert into public.membro_telas (user_id, tela) values ($1, 'clientes')`, [FABI])
  assert.deepEqual(await minhasTelas(FABI), ['kanban', 'clientes', 'painel'])
  assert.ok((await como(FABI, 'select * from public.maps_lugares')).length > 0)
  await como(FABI, `insert into public.clientes_ativos (nome) values ('Cliente da Fabi')`)
  await como(ANA, `delete from public.membro_telas where user_id = $1 and tela = 'clientes'`, [FABI])
  assert.deepEqual(await minhasTelas(FABI), ['kanban', 'painel'])
  // membro não se dá tela nem tira a dos outros, e só enxerga as próprias
  await assert.rejects(como(EDU, `insert into public.membro_telas (user_id, tela) values ($1, 'kanban')`, [EDU]), /row-level security/)
  assert.equal((await como(EDU, 'delete from public.membro_telas where user_id = $1 returning tela', [BRUNO])).length, 0)
  assert.deepEqual((await como(EDU, 'select distinct user_id from public.membro_telas')).map((r) => r.user_id), [EDU])
  assert.equal((await como(ANA, 'select user_id, tela from public.membro_telas')).length, 2 * TODAS.length + 3)
  // a tela que não existe o banco recusa; e só quem é da equipe recebe tela
  await assert.rejects(como(ANA, `insert into public.membro_telas (user_id, tela) values ($1, 'financeiro')`, [FABI]), /invalid input value for enum/)
  await assert.rejects(como(ANA, `insert into public.membro_telas (user_id, tela) values ($1, 'kanban')`, [CARLA]), /foreign key/)
  await assert.rejects(como(ANA, `update public.membro_telas set tela = 'leads' where user_id = $1`, [FABI]), /permission denied/)
  await db.exec('set role anon')
  try {
    await assert.rejects(db.query('select * from public.membro_telas'), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

test('Acessos: quem já era da equipe quando as telas chegaram continua abrindo tudo o que abria', async () => {
  const banco = new PGlite()
  await banco.exec(AUTH_SUPABASE)
  const acessos = ARQUIVOS.findIndex((n) => n.endsWith('_acessos.sql'))
  assert.ok(acessos > 0)
  await migrar(banco, ARQUIVOS.slice(0, acessos))
  await banco.query(`insert into auth.users values ($1, 'bruno@x.com')`, [BRUNO])
  await banco.query(`insert into public.membros (user_id, email, nome) values ($1, 'bruno@x.com', 'Bruno')`, [BRUNO])
  await migrar(banco, ARQUIVOS.slice(acessos))
  const telas = (await banco.query('select tela from public.membro_telas order by tela')).rows.map((r) => r.tela)
  // o Painel gerencial ainda não existia: fica para o administrador liberar
  assert.deepEqual(telas, TODAS)
})

test('Acessos: o script de volta do topo da migration devolve tudo a quem é da equipe', async () => {
  const banco = new PGlite()
  await banco.exec(AUTH_SUPABASE)
  await migrar(banco)
  await banco.query(`insert into auth.users values ($1, 'gil@x.com')`, [FABI])
  await banco.query(`insert into public.membros (user_id, email, nome) values ($1, 'gil@x.com', 'Gil')`, [FABI])
  const gravar = async (sql) => {
    await banco.exec('set role authenticated')
    await banco.query(`select set_config('request.jwt.claim.sub', $1, false)`, [FABI])
    try {
      return (await banco.query(sql)).rows
    } finally {
      await banco.exec('reset role')
    }
  }
  const lead = `insert into public.leads (nome) values ('Depois da volta') returning nome`
  const lugar = `insert into public.maps_lugares (place_id, segmento, local_busca, nome, endereco, telefone, avaliacao) values ('0xvolta:0x1', 'S', 'L', 'N', 'E', 'T', 3)`
  // sem tela nenhuma o banco recusa
  await assert.rejects(gravar(lead), /row-level security/)
  await assert.rejects(gravar(lugar), /row-level security/)
  // as migrations que vieram depois e trocaram as mesmas regras voltam antes, da mais nova para a mais velha
  await voltarVariasEmpresas(banco)
  await banco.exec(scriptDeVolta(ARQUIVOS.find((n) => n.endsWith('_acessos.sql'))))
  assert.deepEqual(await gravar(lead), [{ nome: 'Depois da volta' }])
  await gravar(lugar)
  assert.equal((await banco.query(`select to_regclass('public.membro_telas') as t`)).rows[0].t, null)
})

// ---------- várias empresas ----------
const MIGRATION_EMPRESAS = ARQUIVOS.find((n) => n.endsWith('_varias_empresas.sql'))

// as linhas "-- drop/create/alter/revoke/grant ..." do comentário do topo da migration, sem o "-- "
function scriptDeVolta(arquivo) {
  const linhas = readFileSync(new URL(arquivo, MIGRATIONS), 'utf8').split('\n')
  const topo = linhas.slice(0, linhas.findIndex((l) => !l.startsWith('--')))
  return topo.filter((l) => /^-- (drop|create|alter|revoke|grant) /.test(l)).map((l) => l.slice(3)).join('\n')
}
const MIGRATION_CADASTRO = ARQUIVOS.find((n) => n.endsWith('_empresa_cadastro.sql'))
// o que o topo da migration de várias empresas manda rodar para voltar: o script dele e a função do Painel de antes.
// Antes, a do cadastro da empresa, que mexe nas mesmas funções de acesso e lê public.empresas.
async function voltarVariasEmpresas(banco) {
  await banco.exec(scriptDeVolta(MIGRATION_CADASTRO))
  await banco.exec(scriptDeVolta(MIGRATION_EMPRESAS))
  const painel = readFileSync(new URL('20261112200000_painel_mais_cortes.sql', MIGRATIONS), 'utf8')
  await banco.exec(painel.match(/create or replace function public\.painel_gerencial[\s\S]*?\$fn\$;/)[0])
  await banco.exec(painel.split('\n').filter((l) => /^(revoke|grant) .*painel_gerencial/.test(l)).join('\n'))
}

test('Várias empresas: o que já existia fica com a All Med, sem mexer nas datas, e quem já usava continua vendo e gravando', async () => {
  const banco = new PGlite()
  await banco.exec(AUTH_SUPABASE)
  const i = ARQUIVOS.indexOf(MIGRATION_EMPRESAS)
  assert.ok(i > 0, 'falta a migration de várias empresas')
  await migrar(banco, ARQUIVOS.slice(0, i))
  await banco.query(`insert into auth.users values ($1, 'ana@x.com'), ($2, 'bruno@x.com'), ($3, 'hel@x.com')`, [ANA, BRUNO, HEL])
  await banco.query(`insert into public.membros (user_id, email, nome, papel) values ($1, 'ana@x.com', 'Ana', 'admin'), ($2, 'bruno@x.com', 'Bruno', 'membro')`, [ANA, BRUNO])
  await banco.query('insert into public.membro_telas (user_id, tela) select $1, unnest($2::text[])::public.tela', [BRUNO, TODAS])
  const antes = '2026-10-01T12:00:00.000Z'
  const [{ id }] = (await banco.query(`insert into public.leads (user_id, nome, cnpj, updated_at) values ($1, 'Lead Antigo', '12345678000101', $2) returning id`, [BRUNO, antes])).rows
  await banco.query(`insert into public.atendimentos (lead_id, user_id, tipo, descricao) values ($1, $2, 'ligacao', 'oi')`, [id, BRUNO])
  await banco.query(`insert into public.maps_lugares (place_id, segmento, local_busca, nome, endereco, telefone, avaliacao, updated_at) values ('0xantigo:0x1', 'S', 'L', 'Lugar Antigo', 'E', 'T', 4, $1)`, [antes])
  await banco.query(`insert into public.clientes_ativos (nome) values ('Cliente Antigo Ltda')`)
  await migrar(banco, ARQUIVOS.slice(i))

  const empresas = (await banco.query('select id, nome from public.empresas')).rows
  assert.deepEqual(empresas.map((e) => e.nome), ['All Med'])
  const allMed = empresas[0].id
  for (const tabela of ['leads', 'maps_lugares', 'clientes_ativos', 'membros']) {
    assert.deepEqual((await banco.query(`select distinct empresa_id from public.${tabela}`)).rows, [{ empresa_id: allMed }], tabela)
  }
  // o kanban e a lista de buscas feitas se ordenam por updated_at: a migration não mexe nele
  assert.equal((await banco.query('select updated_at from public.leads')).rows[0].updated_at.toISOString(), antes)
  assert.equal((await banco.query('select updated_at from public.maps_lugares')).rows[0].updated_at.toISOString(), antes)
  const comoBruno = (sql) => comoEm(banco, BRUNO, sql)
  for (const tabela of ['leads_kanban', 'atendimentos', 'maps_empresas', 'clientes_ativos']) assert.equal((await comoBruno(`select * from public.${tabela}`)).length, 1, tabela)
  // o site e o PC de hoje gravam sem dizer a empresa: enquanto a All Med é a única, vai para ela
  assert.equal((await comoBruno(`insert into public.leads (nome) values ('Lead Novo') returning empresa_id`))[0].empresa_id, allMed)
  assert.equal((await comoEm(banco, ANA, `insert into public.leads (nome) values ('Lead da Ana') returning empresa_id`))[0].empresa_id, allMed)
  // a função usuarios, com a chave secreta, cadastra sem dizer a empresa: o membro novo entra na All Med
  await banco.query(`select set_config('request.jwt.claim.sub', '', false)`)
  await banco.exec('grant select, insert on public.membros to service_role; set role service_role')
  try {
    await banco.query(`insert into public.membros (user_id, email, nome) values ($1, 'hel@x.com', 'Hel')`, [HEL])
  } finally {
    await banco.exec('reset role')
  }
  assert.equal((await banco.query('select empresa_id from public.membros where user_id = $1', [HEL])).rows[0].empresa_id, allMed)
})

// Banco próprio: com a segunda empresa, a administradora passa a ter de dizer a empresa ao gravar.
// Ana é a administradora geral; Bruno ficou na All Med, a dona de tudo o que existia antes; Gui é da Empresa B.
let bancoEmpresas
const empresasProntas = () => (bancoEmpresas ??= montarEmpresas())
async function montarEmpresas() {
  const b = new PGlite()
  await b.exec(AUTH_SUPABASE)
  await migrar(b)
  for (const [id, email] of [[ANA, 'ana@x.com'], [BRUNO, 'bruno@x.com'], [CARLA, 'carla@x.com'], [GUI, 'gui@x.com'], [HEL, 'hel@x.com']]) await b.query('insert into auth.users values ($1, $2)', [id, email])
  await b.query(`insert into public.membros (user_id, email, nome, papel) values ($1, 'ana@x.com', 'Ana', 'admin'), ($2, 'bruno@x.com', 'Bruno', 'membro')`, [ANA, BRUNO])
  const c = (uid, sql, params) => comoEm(b, uid, sql, params)
  const [{ id: B }] = await c(ANA, `insert into public.empresas (nome) values ('Empresa B') returning id`)
  const A = (await b.query(`select id from public.empresas where nome = 'All Med'`)).rows[0].id
  await b.query(`insert into public.membros (user_id, email, nome, papel, empresa_id) values ($1, 'gui@x.com', 'Gui', 'membro', $2)`, [GUI, B])
  for (const uid of [BRUNO, GUI]) await b.query('insert into public.membro_telas (user_id, tela) select $1, unnest($2::text[])::public.tela', [uid, TODAS])
  return { b, A, B, c }
}

test('Várias empresas: a administradora geral cria empresas e vê todas; cada membro vê só a dele', async () => {
  const { b, c } = await empresasProntas()
  const nomes = async (uid) => (await c(uid, 'select nome from public.empresas order by nome')).map((e) => e.nome)
  assert.deepEqual(await nomes(ANA), ['All Med', 'Empresa B'])
  assert.deepEqual(await nomes(BRUNO), ['All Med'])
  assert.deepEqual(await nomes(GUI), ['Empresa B'])
  assert.deepEqual(await nomes(CARLA), [])
  // só a administradora cria e muda empresa; o nome não se repete; empresa não se apaga
  await assert.rejects(c(BRUNO, `insert into public.empresas (nome) values ('Empresa do Bruno')`), /row-level security/)
  assert.equal((await c(GUI, `update public.empresas set nome = 'Trocada' returning id`)).length, 0)
  await assert.rejects(c(ANA, `insert into public.empresas (nome) values (' empresa b ')`), /empresas_nome_unico/)
  await assert.rejects(c(ANA, 'delete from public.empresas'), /permission denied/)
  await b.exec('set role anon')
  try {
    await assert.rejects(b.query('select * from public.empresas'), /permission denied/)
  } finally {
    await b.exec('reset role')
  }
})

test('Várias empresas: quem é de uma empresa não lê, não grava e não mexe nos leads e no histórico da outra', async () => {
  const { A, B, c } = await empresasProntas()
  // a mesma empresa prospectada pode ser lead nas duas
  const [daA] = await c(BRUNO, `insert into public.leads (nome, cnpj, place_id) values ('Lead da All Med', '98765432000101', '0xemp:0x1') returning id, empresa_id`)
  const [daB] = await c(GUI, `insert into public.leads (nome, cnpj) values ('Lead da B', '98765432000101') returning id, empresa_id`)
  assert.deepEqual([daA.empresa_id, daB.empresa_id], [A, B])
  await c(BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'oi')`, [daA.id])
  await c(GUI, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'oi')`, [daB.id])
  for (const [quem, alheio, outra] of [[GUI, daA.id, A], [BRUNO, daB.id, B]]) {
    assert.equal((await c(quem, 'select * from public.leads where id = $1', [alheio])).length, 0)
    assert.equal((await c(quem, 'select * from public.leads_kanban where id = $1', [alheio])).length, 0)
    assert.equal((await c(quem, 'select * from public.atendimentos where lead_id = $1', [alheio])).length, 0)
    assert.equal((await c(quem, `update public.leads set status = 'ganho' where id = $1 returning id`, [alheio])).length, 0)
    await assert.rejects(c(quem, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'intruso')`, [alheio]), /row-level security/)
    await assert.rejects(c(quem, `insert into public.leads (nome, empresa_id) values ('intruso', $1)`, [outra]), /row-level security/)
  }
  // dentro da empresa a mesma empresa prospectada continua entrando uma vez só; o envio em lote ignora a repetida
  await assert.rejects(c(GUI, `insert into public.leads (nome, cnpj) values ('B de novo', '98765432000101')`), (err) => err.code === '23505')
  const lote = `insert into public.leads (nome, place_id) values ('Lote da B', '0xemp:0x9') on conflict (empresa_id, place_id) do nothing returning nome`
  assert.deepEqual(await c(GUI, lote), [{ nome: 'Lote da B' }])
  assert.deepEqual(await c(GUI, lote), [])
  // a administradora vê as duas e, com duas empresas, tem de dizer em qual grava
  assert.deepEqual((await c(ANA, 'select empresa_id from public.leads_kanban where id in ($1, $2) order by nome', [daA.id, daB.id])).map((l) => l.empresa_id), [A, B])
  await assert.rejects(c(ANA, `insert into public.leads (nome) values ('Sem empresa')`), (err) => err.code === '23502')
  const [daAna] = await c(ANA, `insert into public.leads (nome, empresa_id) values ('Da Ana na B', $1) returning id`, [B])
  assert.equal((await c(GUI, 'select id from public.leads where id = $1', [daAna.id])).length, 1)
  assert.equal((await c(BRUNO, 'select id from public.leads where id = $1', [daAna.id])).length, 0)
  // o lead não muda de empresa
  await assert.rejects(c(ANA, 'update public.leads set empresa_id = $1 where id = $2', [A, daAna.id]), /permission denied/)
})

test('Várias empresas: o mapa do Google Maps e os clientes ativos são de cada empresa', async () => {
  const { A, c } = await empresasProntas()
  const guardar = (uid, nome) =>
    c(uid, `insert into public.maps_lugares (place_id, segmento, local_busca, nome, endereco, telefone, avaliacao) values ('0xemp:0x1', 'Transportadora', 'Lapa', $1, 'R. A, 1', '(11) 3333-0001', 4.5)
            on conflict (empresa_id, place_id, segmento, local_busca) do update set nome = excluded.nome`, [nome])
  await guardar(BRUNO, 'Na All Med')
  await guardar(GUI, 'Na B')
  await guardar(GUI, 'Na B, de novo')
  // a All Med já tem esse lugar como lead, a B não: "no kanban" é de cada empresa
  assert.deepEqual(await c(BRUNO, `select nome, enviado from public.maps_empresas where place_id = '0xemp:0x1'`), [{ nome: 'Na All Med', enviado: true }])
  assert.deepEqual(await c(GUI, `select nome, enviado from public.maps_empresas where place_id = '0xemp:0x1'`), [{ nome: 'Na B, de novo', enviado: false }])
  assert.deepEqual(await c(GUI, 'select local_busca, encontrados, enviados from public.maps_grupos'), [{ local_busca: 'Lapa', encontrados: 1, enviados: 0 }])
  assert.equal((await c(ANA, `select empresa_id from public.maps_grupos where local_busca = 'Lapa'`)).length, 2)
  // excluir a busca na B não tira a da All Med
  assert.equal((await c(GUI, `update public.maps_lugares set deleted_at = now() where local_busca = 'Lapa' returning id`)).length, 1)
  assert.equal((await c(BRUNO, `select * from public.maps_empresas where local_busca = 'Lapa'`)).length, 1)
  // o mesmo cliente pode estar nas duas listas, e cada uma mexe só na sua
  await c(BRUNO, `insert into public.clientes_ativos (nome) values ('Cliente Comum Ltda')`)
  await c(GUI, `insert into public.clientes_ativos (nome) values ('Cliente Comum Ltda'), ('Cliente Só da B')`)
  const lista = async (uid) => (await c(uid, 'select nome from public.clientes_ativos where deleted_at is null order by nome')).map((x) => x.nome)
  assert.deepEqual(await lista(BRUNO), ['Cliente Comum Ltda'])
  assert.deepEqual(await lista(GUI), ['Cliente Comum Ltda', 'Cliente Só da B'])
  assert.equal((await c(BRUNO, 'update public.clientes_ativos set deleted_at = now() returning id')).length, 1)
  assert.deepEqual(await lista(GUI), ['Cliente Comum Ltda', 'Cliente Só da B'])
  await assert.rejects(c(GUI, `insert into public.clientes_ativos (nome, empresa_id) values ('Na All Med', $1)`, [A]), /row-level security/)
})

test('Várias empresas: o Painel de cada empresa conta só os dados dela', async () => {
  const { b, A, B, c } = await empresasProntas()
  const painel = async (uid, empresa) => (await c(uid, 'select public.painel_gerencial(null, null, $1) as p', [empresa]))[0].p
  const leads = async (empresa) => Number((await b.query('select count(*) as n from public.leads where empresa_id = $1 and deleted_at is null', [empresa])).rows[0].n)
  // sem dizer a empresa, o membro vê a dele
  const daA = await painel(BRUNO, null)
  const daB = await painel(GUI, null)
  assert.deepEqual([daA.atual.leads_novos, daB.atual.leads_novos], [await leads(A), await leads(B)])
  assert.notEqual(daA.atual.leads_novos, daB.atual.leads_novos)
  assert.deepEqual([daA.atual.contatos, daB.atual.contatos], [1, 1])
  assert.deepEqual([daA.hoje.clientes_ativos, daB.hoje.clientes_ativos], [0, 2])
  assert.deepEqual([daA.hoje.empresas, daA.hoje.empresas_lead, daB.hoje.empresas], [1, 1, 0])
  // o membro não abre o Painel da outra empresa; a administradora abre o de qualquer uma, mas tem de dizer qual
  assert.equal(await painel(GUI, A), null)
  assert.deepEqual((await painel(ANA, B)).atual, daB.atual)
  assert.equal(await painel(ANA, null), null)
})

test('Várias empresas: excluir registro do histórico respeita a empresa; o Painel de uma não soma a outra nem o excluído', async () => {
  const { B, c } = await empresasProntas()
  const contatos = async (uid, empresa) => (await c(uid, 'select public.painel_gerencial(null, null, $1) as p', [empresa]))[0].p?.atual.contatos
  const [lb] = await c(GUI, `insert into public.leads (nome) values ('Lead da Empresa B') returning id`)
  const [ab] = await c(GUI, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'Empresa B') returning id`, [lb.id])
  const daB = await contatos(GUI, null)
  // um contato novo na All Med não entra no Painel da Empresa B
  const [la] = await c(BRUNO, `insert into public.leads (nome) values ('Lead da All Med') returning id`)
  const [aa] = await c(BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'All Med') returning id`, [la.id])
  assert.equal(await contatos(GUI, null), daB)
  assert.equal(await contatos(ANA, B), daB)
  // cada um vê só o histórico da empresa dele, e nenhum membro exclui, nem da própria empresa nem da outra
  assert.equal((await c(GUI, 'select id from public.atendimentos where id = $1', [aa.id])).length, 0)
  assert.equal((await c(BRUNO, 'select id from public.atendimentos where id = $1', [ab.id])).length, 0)
  for (const [quem, id] of [[GUI, aa.id], [BRUNO, ab.id], [GUI, ab.id]]) await assert.rejects(c(quem, 'select public.excluir_atendimento($1)', [id]), /administrador/)
  // a administradora exclui o da Empresa B: some para o Gui e do Painel da B; o da All Med continua
  await c(ANA, 'select public.excluir_atendimento($1)', [ab.id])
  assert.equal((await c(GUI, 'select id from public.atendimentos where id = $1', [ab.id])).length, 0)
  assert.equal((await c(BRUNO, 'select id from public.atendimentos where id = $1', [aa.id])).length, 1)
  assert.equal(await contatos(GUI, null), daB - 1)
  assert.equal(await contatos(ANA, B), daB - 1)
  // quem é da All Med não abre o Painel da Empresa B
  assert.equal(await contatos(BRUNO, B), undefined)
})

// O que o site manda depois de escolher a empresa: ela vai explícita em toda gravação. No envio em lote e ao guardar uma
// busca, o upsert do PostgREST regrava as colunas que envia, empresa_id junto.
test('Várias empresas: o site grava na empresa escolhida, dizendo qual; ninguém grava na empresa que não é dele', async () => {
  const { A, B, c } = await empresasProntas()
  const lote = (uid, empresa, nome) =>
    c(uid, `insert into public.leads (nome, place_id, origem, empresa_id) values ($1, '0xescolha:0x1', 'maps', $2) on conflict (empresa_id, place_id) do nothing returning empresa_id`, [nome, empresa])
  const colunas = ['place_id', 'segmento', 'local_busca', 'nome', 'endereco', 'telefone', 'avaliacao', 'deleted_at', 'empresa_id']
  const busca = (uid, empresa, nome) =>
    c(uid, `insert into public.maps_lugares (${colunas}) values ('0xescolha:0x1', 'Padaria', 'Centro', $1, 'R. C, 3', '(11) 3333-0003', 4.2, null, $2)
            on conflict (empresa_id, place_id, segmento, local_busca) do update set ${colunas.map((k) => `${k} = excluded.${k}`).join(', ')} returning empresa_id`, [nome, empresa])
  // a administradora escolheu a Empresa B: grava lá, e a mesma empresa ou a mesma busca de novo não duplica
  assert.deepEqual(await lote(ANA, B, 'Padaria do Centro'), [{ empresa_id: B }])
  assert.deepEqual(await lote(ANA, B, 'Padaria do Centro'), [])
  assert.deepEqual(await busca(ANA, B, 'Padaria do Centro'), [{ empresa_id: B }])
  assert.deepEqual(await busca(ANA, B, 'Padaria do Centro (nome novo)'), [{ empresa_id: B }])
  assert.deepEqual(await c(GUI, `select nome from public.maps_empresas where place_id = '0xescolha:0x1'`), [{ nome: 'Padaria do Centro (nome novo)' }])
  // depois, na All Med, o mesmo lugar vira lead de novo: cada empresa fica com o seu
  assert.deepEqual(await lote(ANA, A, 'Padaria do Centro'), [{ empresa_id: A }])
  // o membro dizendo a empresa dele grava; dizendo a outra, o banco recusa
  assert.deepEqual(await busca(GUI, B, 'Padaria do Centro (pelo Gui)'), [{ empresa_id: B }])
  assert.deepEqual(await c(GUI, `insert into public.clientes_ativos (nome, empresa_id) values ('Cliente escolhido', $1) returning empresa_id`, [B]), [{ empresa_id: B }])
  await assert.rejects(lote(GUI, A, 'Intruso'), /row-level security/)
  await assert.rejects(busca(GUI, A, 'Intruso'), /row-level security/)
  await assert.rejects(c(GUI, `insert into public.clientes_ativos (nome, empresa_id) values ('Intruso', $1)`, [A]), /row-level security/)
})

// A exclusão antiga (20261116120000, sem empresa) pode ter rodado no CRM online antes da de várias empresas: as colunas
// e a função já existiriam. A migration da exclusão roda de novo sem erro e continua escondendo o excluído.
test('Histórico: a migration da exclusão roda de novo sem erro e mantém o filtro do excluído', async () => {
  const banco = new PGlite()
  await banco.exec(AUTH_SUPABASE)
  await migrar(banco)
  const exclusao = ARQUIVOS.find((n) => n.endsWith('_excluir_atendimento.sql'))
  assert.ok(ARQUIVOS.indexOf(exclusao) > ARQUIVOS.indexOf(MIGRATION_EMPRESAS), 'a exclusão roda depois de várias empresas')
  await banco.exec(readFileSync(new URL(exclusao, MIGRATIONS), 'utf8'))
  await banco.query(`insert into auth.users values ($1, 'ana@x.com'), ($2, 'bruno@x.com')`, [ANA, BRUNO])
  await banco.query(`insert into public.membros (user_id, email, nome, papel) values ($1, 'ana@x.com', 'Ana', 'admin'), ($2, 'bruno@x.com', 'Bruno', 'membro')`, [ANA, BRUNO])
  await banco.query('insert into public.membro_telas (user_id, tela) select $1, unnest($2::text[])::public.tela', [BRUNO, TODAS])
  const [{ id: lead }] = await comoEm(banco, BRUNO, `insert into public.leads (nome) values ('Lead da conferência') returning id`)
  const [{ id }] = await comoEm(banco, BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'ligacao', 'oi') returning id`, [lead])
  const contatos = async () => (await comoEm(banco, BRUNO, 'select public.painel_gerencial() as p'))[0].p.atual.contatos
  assert.equal(await contatos(), 1)
  await comoEm(banco, ANA, 'select public.excluir_atendimento($1)', [id])
  assert.equal((await comoEm(banco, BRUNO, 'select id from public.atendimentos')).length, 0)
  assert.equal(await contatos(), 0)
  // um Painel só, o de três parâmetros: a chamada do site (dois parâmetros) não fica ambígua
  assert.deepEqual((await banco.query(`select pg_get_function_identity_arguments(oid) as a from pg_proc where proname = 'painel_gerencial'`)).rows.map((r) => r.a), ['p_de timestamp with time zone, p_ate timestamp with time zone, p_empresa uuid'])
})

test('Várias empresas: cada membro é de uma empresa e vê só a equipe dela; empresa excluída fecha tudo para quem é dela', async () => {
  const { b, B, c } = await empresasProntas()
  const equipe = async (uid) => (await c(uid, 'select nome from public.membros order by nome')).map((m) => m.nome)
  assert.deepEqual(await equipe(GUI), ['Gui'])
  assert.deepEqual(await equipe(BRUNO), ['Ana', 'Bruno'])
  assert.deepEqual(await equipe(ANA), ['Ana', 'Bruno', 'Gui'])
  // com duas empresas, membro cadastrado sem empresa o banco recusa; administrador não precisa de empresa
  await b.query(`select set_config('request.jwt.claim.sub', '', false)`)
  await assert.rejects(b.query(`insert into public.membros (user_id, email, nome) values ($1, 'hel@x.com', 'Hel')`, [HEL]), /membros_membro_tem_empresa/)
  await b.query(`insert into public.membros (user_id, email, nome, papel) values ($1, 'hel@x.com', 'Hel', 'admin')`, [HEL])
  assert.deepEqual((await c(HEL, 'select nome from public.empresas order by nome')).map((e) => e.nome), ['All Med', 'Empresa B'])
  // empresa excluída (deleted_at): quem é dela não abre mais nada, nem o Painel; a administradora ainda a vê, para trazer de volta
  const telas = async (uid) => (await c(uid, 'select public.minhas_telas() as t'))[0].t
  assert.deepEqual(await telas(GUI), [...TODAS, 'painel'])
  await c(ANA, 'update public.empresas set deleted_at = now() where id = $1', [B])
  assert.equal((await c(GUI, 'select * from public.leads')).length, 0)
  assert.equal((await c(GUI, 'select id from public.empresas')).length, 0)
  assert.equal((await c(GUI, 'select public.painel_gerencial() as p'))[0].p, null)
  await assert.rejects(c(GUI, `insert into public.leads (nome) values ('Depois de excluída')`), /row-level security/)
  assert.equal((await c(ANA, 'select id from public.empresas where id = $1', [B])).length, 1)
  // nem tela nenhuma: a API do PC (Prospecção e buscas do Google) confere esta lista, e não os dados do CRM online
  assert.deepEqual(await telas(GUI), [])
  assert.deepEqual(await c(GUI, `select crm.pode('prospeccao', 'buscas') as p`), [{ p: false }])
  // quem é da outra empresa e a administradora seguem iguais; trazer a empresa de volta devolve as telas
  assert.deepEqual(await telas(BRUNO), [...TODAS, 'painel'])
  assert.deepEqual(await telas(ANA), [...TODAS, 'painel'])
  await c(ANA, 'update public.empresas set deleted_at = null where id = $1', [B])
  assert.deepEqual(await telas(GUI), [...TODAS, 'painel'])
})

// o que a janela Empresas faz (só o administrador): criar, renomear e excluir, que é preencher deleted_at
test('Várias empresas: só a administradora cria, renomeia e exclui empresa; o nome não se repete entre as que existem', async () => {
  const { c } = await empresasProntas()
  const [{ id }] = await c(ANA, `insert into public.empresas (nome) values ('Empresa Nova') returning id`)
  assert.deepEqual(await c(ANA, `update public.empresas set nome = 'Empresa Renomeada' where id = $1 returning nome`, [id]), [{ nome: 'Empresa Renomeada' }])
  await assert.rejects(c(ANA, `update public.empresas set nome = ' all med ' where id = $1`, [id]), /empresas_nome_unico/)
  await assert.rejects(c(ANA, `update public.empresas set nome = '' where id = $1`, [id]), /check/)
  await assert.rejects(c(ANA, 'update public.empresas set created_at = now() where id = $1', [id]), /permission denied/)
  assert.equal((await c(BRUNO, `update public.empresas set nome = 'Tomada', deleted_at = now() returning id`)).length, 0)
  // excluída, ela some para quem é dela e o nome fica livre para outra empresa
  await c(ANA, 'update public.empresas set deleted_at = now() where id = $1', [id])
  assert.deepEqual(await c(ANA, `insert into public.empresas (nome) values ('Empresa Renomeada') returning nome`), [{ nome: 'Empresa Renomeada' }])
})

test('Várias empresas: o script de volta tira as empresas e devolve as chaves únicas e o Painel de antes', async () => {
  const banco = new PGlite()
  await banco.exec(AUTH_SUPABASE)
  await migrar(banco)
  await banco.query(`insert into auth.users values ($1, 'ana@x.com')`, [ANA])
  await banco.query(`insert into public.membros (user_id, email, nome, papel) values ($1, 'ana@x.com', 'Ana', 'admin')`, [ANA])
  await comoEm(banco, ANA, `insert into public.leads (nome, cnpj) values ('Antes da volta', '11111111000101')`)
  await voltarVariasEmpresas(banco)
  assert.equal((await banco.query(`select to_regclass('public.empresas') as t`)).rows[0].t, null)
  // o site de antes: envio em lote pela chave única de antes, kanban e Painel com dois parâmetros
  const lote = await comoEm(banco, ANA, `insert into public.leads (nome, cnpj) values ('Repetido', '11111111000101'), ('Novo', '22222222000101') on conflict (cnpj) do nothing returning nome`)
  assert.deepEqual(lote.map((l) => l.nome), ['Novo'])
  assert.equal((await comoEm(banco, ANA, 'select * from public.leads_kanban')).length, 2)
  assert.equal((await comoEm(banco, ANA, 'select public.painel_gerencial(null, null) as p'))[0].p.atual.leads_novos, 2)
})

// ---------- cadastro da empresa (pedido do Filipe em 17/11/2026: "para cadastrar, deve pegar mais informações da empresa") ----------
// Campos escolhidos por ele em 03/12/2026; só o nome é obrigatório.
const CADASTRO = {
  razao_social: 'Clínica Exemplo Ltda',
  cnpj: '11222333000181',
  telefone: '(11) 3333-4444',
  email: 'contato@exemplo.com.br',
  endereco: 'Rua das Flores, 100',
  complemento: 'Sala 2',
  bairro: 'Centro',
  cep: '01001000',
  cidade: 'São Paulo',
  uf: 'SP',
  responsavel: 'Maria Souza',
  responsavel_telefone: '(11) 98888-7777',
  responsavel_email: 'maria@exemplo.com.br',
  observacoes: 'Atende de segunda a sexta.',
}
const inserirEmpresa = (c, uid, campos) => {
  const cols = Object.keys(campos)
  return c(uid, `insert into public.empresas (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(campos))
}
const cadastroDe = async (c, uid, id) => (await c(uid, 'select * from public.empresas_cadastro() where id = $1', [id]))[0]
const so = (linha, chaves) => Object.fromEntries(chaves.map((k) => [k, linha[k]]))

test('Empresas: a administradora cadastra a empresa com os dados dela e edita depois; só o nome é obrigatório', async () => {
  const { c } = await empresasProntas()
  const [{ id }] = await inserirEmpresa(c, ANA, { nome: 'Clínica Exemplo', ...CADASTRO })
  assert.deepEqual(so(await cadastroDe(c, ANA, id), Object.keys(CADASTRO)), CADASTRO)
  // só com o nome, o resto fica vazio para completar depois
  const [{ id: simples }] = await inserirEmpresa(c, ANA, { nome: 'Só o Nome' })
  assert.equal((await cadastroDe(c, ANA, simples)).cnpj, null)
  // editar troca e limpa campos; o CNPJ novo também é conferido (aqui, um com letras, do formato que a Receita usa desde 2026)
  await c(ANA, `update public.empresas set telefone = null, cidade = 'Campinas', cnpj = '12ABC34501DE35' where id = $1`, [id])
  assert.deepEqual(so(await cadastroDe(c, ANA, id), ['telefone', 'cidade', 'cnpj']), { telefone: null, cidade: 'Campinas', cnpj: '12ABC34501DE35' })
  // a lista do cadastro vem em ordem de nome e sem as excluídas
  await c(ANA, 'update public.empresas set deleted_at = now() where id = $1', [simples])
  const nomes = (await c(ANA, 'select nome from public.empresas_cadastro()')).map((e) => e.nome)
  assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b)))
  assert.ok(nomes.includes('Clínica Exemplo') && !nomes.includes('Só o Nome'))
})

test('Empresas: o banco recusa CNPJ com dígito errado, CNPJ repetido entre as ativas e campo fora do formato', async () => {
  const { c } = await empresasProntas()
  const [{ id }] = await inserirEmpresa(c, ANA, { nome: 'Conferida', cnpj: '98765432000198' })
  const recusa = (campos, motivo) => assert.rejects(c(ANA, `update public.empresas set ${Object.keys(campos).map((k, i) => `${k} = $${i + 2}`).join(', ')} where id = $1`, [id, ...Object.values(campos)]), motivo, JSON.stringify(campos))
  // dígito verificador errado, todos iguais, com pontuação (a tela tira antes de gravar), letra minúscula e curto
  for (const cnpj of ['98765432000199', '00000000000000', '11111111111111', '98.765.432/0001-98', '12abc34501de35', '9876543200019']) await recusa({ cnpj }, /empresas_cnpj_check/)
  await recusa({ uf: 'XX' }, /empresas_uf_check/)
  await recusa({ cep: '01001-000' }, /empresas_cep_check/)
  await recusa({ email: 'sem-arroba.com' }, /empresas_email_check/)
  await recusa({ responsavel_email: 'maria@' }, /empresas_responsavel_email_check/)
  await recusa({ razao_social: '  ' }, /empresas_razao_social_check/)
  await recusa({ observacoes: 'x'.repeat(2001) }, /empresas_observacoes_check/)
  await recusa({ telefone: '9'.repeat(51) }, /empresas_telefone_check/)
  // o mesmo CNPJ não entra em duas empresas ativas; excluída a primeira, ele fica livre
  await assert.rejects(inserirEmpresa(c, ANA, { nome: 'Repetida', cnpj: '98765432000198' }), /empresas_cnpj_unico/)
  await c(ANA, 'update public.empresas set deleted_at = now() where id = $1', [id])
  assert.equal((await inserirEmpresa(c, ANA, { nome: 'Sucessora', cnpj: '98765432000198' })).length, 1)
})

test('Empresas: o cadastro só a administradora lê e grava; o membro lê só o nome da empresa dele', async () => {
  const { b, A, c } = await empresasProntas()
  // o membro lê o que a tela usa para entrar (id, nome e se foi excluída), nada do cadastro
  assert.deepEqual(await c(BRUNO, 'select id, nome, deleted_at from public.empresas'), [{ id: A, nome: 'All Med', deleted_at: null }])
  for (const coluna of ['razao_social', 'cnpj', 'responsavel_telefone', 'responsavel_email', '*']) await assert.rejects(c(BRUNO, `select ${coluna} from public.empresas`), /permission denied/, coluna)
  for (const uid of [BRUNO, GUI, CARLA]) assert.deepEqual(await c(uid, 'select * from public.empresas_cadastro()'), [], uid)
  // nem grava: a RLS recusa a linha nova e não acha a dele para mudar
  await assert.rejects(inserirEmpresa(c, BRUNO, { nome: 'Do Bruno', cnpj: '45678901000175' }), /row-level security/)
  assert.deepEqual(await c(BRUNO, `update public.empresas set razao_social = 'Tomada', responsavel_email = 'eu@x.com' returning id`), [])
  // visitante sem login não chama a função
  await b.exec('set role anon')
  try {
    await assert.rejects(b.query('select * from public.empresas_cadastro()'), /permission denied/)
  } finally {
    await b.exec('reset role')
  }
  // o dado pessoal fica marcado no banco (LGPD): o responsável é uma pessoa
  const marcadas = (await b.query(`select attname as coluna from pg_attribute where attrelid = 'public.empresas'::regclass and col_description(attrelid, attnum) like 'Sensível: dado pessoal%' order by attname`)).rows
  assert.deepEqual(marcadas.map((m) => m.coluna), ['responsavel', 'responsavel_email', 'responsavel_telefone'])
})

test('Empresas: a migration do cadastro roda de novo sem erro, e o script de volta guarda o cadastro numa cópia antes de tirar as colunas', async () => {
  const banco = new PGlite()
  await banco.exec(AUTH_SUPABASE)
  await migrar(banco)
  await banco.exec(readFileSync(new URL(MIGRATION_CADASTRO, MIGRATIONS), 'utf8'))
  await banco.query(`insert into auth.users values ($1, 'ana@x.com'), ($2, 'bruno@x.com')`, [ANA, BRUNO])
  await banco.query(`insert into public.membros (user_id, email, nome, papel) values ($1, 'ana@x.com', 'Ana', 'admin'), ($2, 'bruno@x.com', 'Bruno', 'membro')`, [ANA, BRUNO])
  await banco.query('insert into public.membro_telas (user_id, tela) select $1, unnest($2::text[])::public.tela', [BRUNO, TODAS])
  await banco.query(`update public.empresas set cnpj = '11222333000181', responsavel = 'Maria Souza'`)
  await banco.exec(scriptDeVolta(MIGRATION_CADASTRO))
  // as colunas e a função saíram; a cópia, fora do alcance do site, guarda o que estava cadastrado
  assert.equal((await banco.query(`select count(*)::int as n from information_schema.columns where table_schema = 'public' and table_name = 'empresas' and column_name = 'cnpj'`)).rows[0].n, 0)
  assert.equal((await banco.query(`select to_regprocedure('public.empresas_cadastro()') as f`)).rows[0].f, null)
  assert.deepEqual((await banco.query('select nome, cnpj, responsavel from crm.empresas_copia')).rows, [{ nome: 'All Med', cnpj: '11222333000181', responsavel: 'Maria Souza' }])
  await assert.rejects(comoEm(banco, ANA, 'select * from crm.empresas_copia'), /permission denied/)
  // o site de antes lê a empresa inteira e o membro segue trabalhando
  assert.equal((await comoEm(banco, BRUNO, 'select * from public.empresas')).length, 1)
  assert.equal((await comoEm(banco, BRUNO, `insert into public.leads (nome) values ('Depois da volta') returning nome`)).length, 1)
})

// ---------- excluir registro do histórico (pedido do Filipe em 16/11/2026) ----------
// só o administrador, sem prazo, só registro manual; excluir esconde o registro e guarda quem excluiu e quando
const excluir = (uid, id) => como(uid, 'select public.excluir_atendimento($1)', [id])

test('Histórico: o administrador exclui um registro manual; ele some da ficha e do último contato, mas fica guardado', async () => {
  const l = await novoLead(ANA, { nome: 'Lead do registro errado' })
  const [certo] = await como(BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao, data) values ($1, 'ligacao', 'certo', '2026-11-10T12:00:00Z') returning id`, [l.id])
  const [errado] = await como(BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao, data) values ($1, 'email', 'lead errado', '2026-11-12T12:00:00Z') returning id`, [l.id])
  await excluir(ANA, errado.id)
  assert.deepEqual((await como(BRUNO, 'select id from public.atendimentos where lead_id = $1', [l.id])).map((a) => a.id), [certo.id])
  const [k] = await como(ANA, 'select ultimo_atendimento from public.leads_kanban where id = $1', [l.id])
  assert.equal(new Date(k.ultimo_atendimento).toISOString(), '2026-11-10T12:00:00.000Z')
  // no banco o registro continua, com quem excluiu e quando
  const [guardado] = (await db.query('select descricao, deleted_by, deleted_at from public.atendimentos where id = $1', [errado.id])).rows
  assert.equal(guardado.descricao, 'lead errado')
  assert.equal(guardado.deleted_by, ANA)
  assert.ok(guardado.deleted_at instanceof Date)
  // excluir de novo avisa, em vez de passar calado
  await assert.rejects(excluir(ANA, errado.id), /não encontrado/)
})

test('Histórico: membro não exclui, nem o que ele mesmo registrou; mudança de etapa não se exclui; ninguém marca à mão', async () => {
  const l = await novoLead(ANA, { nome: 'Lead do histórico fixo' })
  const [a] = await como(BRUNO, `insert into public.atendimentos (lead_id, tipo, descricao) values ($1, 'whatsapp', 'oi') returning id`, [l.id])
  for (const quem of [BRUNO, CARLA, DANI]) await assert.rejects(excluir(quem, a.id), /administrador/)
  await como(ANA, `update public.leads set status = 'contato' where id = $1`, [l.id])
  const [st] = (await db.query(`select id from public.atendimentos where lead_id = $1 and tipo = 'status'`, [l.id])).rows
  await assert.rejects(excluir(ANA, st.id), /mudança de etapa/)
  // o caminho é só a função: update e delete diretos continuam negados
  await assert.rejects(como(ANA, 'update public.atendimentos set deleted_at = now() where id = $1', [a.id]), /permission denied/)
  await assert.rejects(como(ANA, 'delete from public.atendimentos where id = $1', [a.id]), /permission denied/)
  assert.equal((await como(BRUNO, 'select id from public.atendimentos where id = $1', [a.id])).length, 1)
  await db.exec('set role anon')
  try {
    await assert.rejects(db.query('select public.excluir_atendimento($1)', [a.id]), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

// ---------- calendário dos contatos do Painel (pedido do Filipe em 02/12/2026) ----------
// Cada dia do período com quantos contatos teve e, num dia, o que foi feito. A regra é a do ritmo do Painel: só registro
// manual (mudança de etapa não conta), sem o excluído, dos leads da empresa (arquivado inclusive), dia no horário de São Paulo.
// Banco próprio com duas empresas; o cenário entra direto, como dona das tabelas, para escolher as datas.
let bancoCalendario
const calendarioPronto = () => (bancoCalendario ??= montarCalendario())
async function montarCalendario() {
  const b = new PGlite()
  await b.exec(AUTH_SUPABASE)
  await migrar(b)
  // a migration roda de novo sem erro (no SQL Editor, quem rodou duas vezes não quebra nada)
  await migrar(b, ARQUIVOS.filter((n) => n.endsWith('_calendario_contatos.sql')))
  for (const [id, email] of [[ANA, 'ana@x.com'], [BRUNO, 'bruno@x.com'], [CARLA, 'carla@x.com'], [DANI, 'dani@x.com'], [GUI, 'gui@x.com']]) await b.query('insert into auth.users values ($1, $2)', [id, email])
  // Bruno é membro ativo sem nenhuma tela marcada: o Painel abre para ele mesmo assim
  await b.query(`insert into public.membros (user_id, email, nome, papel, ativo) values ($1, 'ana@x.com', 'Ana', 'admin', true), ($2, 'bruno@x.com', 'Bruno', 'membro', true), ($3, 'dani@x.com', 'Dani', 'membro', false)`, [ANA, BRUNO, DANI])
  const c = (uid, sql, params) => comoEm(b, uid, sql, params)
  const [{ id: B }] = await c(ANA, `insert into public.empresas (nome) values ('Empresa B') returning id`)
  const A = (await b.query(`select id from public.empresas where nome = 'All Med'`)).rows[0].id
  await b.query(`insert into public.membros (user_id, email, nome, papel, empresa_id) values ($1, 'gui@x.com', 'Gui', 'membro', $2)`, [GUI, B])
  await b.query(
    `insert into public.leads (id, user_id, nome, empresa_id, deleted_at) values
      ($1, $4, 'Padaria Aurora', $5, null),
      ($2, $4, 'Transportes Boa Viagem', $5, '2026-09-20T12:00:00Z'),
      ($3, $4, 'Clínica da Empresa B', $6, null)`,
    [L(1), L(2), L(3), ANA, A, B],
  )
  await b.query(
    `insert into public.atendimentos (lead_id, user_id, tipo, descricao, data, deleted_at, deleted_by) values
      ($1, $4, 'ligacao', 'oi', '2026-09-08T12:00:00Z', null, null),
      ($1, $4, 'whatsapp', 'oi', '2026-09-08T20:15:00Z', null, null),
      ($2, $4, 'email', 'oi', '2026-09-08T14:30:00Z', null, null),
      ($1, $4, 'visita', 'oi', '2026-09-09T02:30:00Z', null, null),
      ($1, $4, 'status', 'Status alterado de Novo para Em contato', '2026-09-08T13:00:00Z', null, null),
      ($1, $4, 'reuniao', 'oi', '2026-09-10T13:00:00Z', null, null),
      ($1, $4, 'outro', 'registro errado', '2026-09-10T15:00:00Z', '2026-09-11T12:00:00Z', $6),
      ($1, $4, 'ligacao', 'oi', '2026-09-15T12:00:00Z', null, null),
      ($3, $5, 'ligacao', 'oi', '2026-09-08T15:00:00Z', null, null)`,
    [L(1), L(2), L(3), BRUNO, GUI, ANA],
  )
  return { b, A, B, c }
}
const porDia = async (uid, de, ate, empresa = null) => {
  const { c } = await calendarioPronto()
  return c(uid, 'select dia::text, contatos from public.contatos_por_dia($1, $2, $3)', [de, ate, empresa])
}
const doDia = async (uid, dia, empresa = null) => {
  const { c } = await calendarioPronto()
  return c(uid, 'select * from public.contatos_do_dia($1, $2)', [dia, empresa])
}

test('Calendário: contatos por dia no horário de São Paulo, só os registros manuais, sem o excluído e com os leads arquivados', async () => {
  // dia 8: ligação às 9h, e-mail às 11h30 (lead arquivado), WhatsApp às 17h15 e a visita das 02h30 UTC do dia 9, que foi
  // às 23h30 do dia 8 em São Paulo; a mudança de etapa não conta. Dia 10: a reunião; o registro excluído sai.
  const esperado = [
    { dia: '2026-09-08', contatos: 4 },
    { dia: '2026-09-10', contatos: 1 },
  ]
  assert.deepEqual(await porDia(BRUNO, ...PERIODO), esperado)
  const { A } = await calendarioPronto()
  assert.deepEqual(await porDia(ANA, ...PERIODO, A), esperado)
  // sem início, desde o começo; sem fim, até agora: entra a ligação do dia 15
  assert.deepEqual(await porDia(BRUNO, null, null), [...esperado, { dia: '2026-09-15', contatos: 1 }])
})

test('Calendário: o que foi feito num dia, em ordem de horário, com a hora de Brasília, o tipo e o lead, sem o texto do registro', async () => {
  assert.deepEqual(await doDia(BRUNO, '2026-09-08'), [
    { hora: '09:00', tipo: 'ligacao', lead: 'Padaria Aurora' },
    { hora: '11:30', tipo: 'email', lead: 'Transportes Boa Viagem' },
    { hora: '17:15', tipo: 'whatsapp', lead: 'Padaria Aurora' },
    { hora: '23:30', tipo: 'visita', lead: 'Padaria Aurora' },
  ])
  // o registro excluído do dia 10 fica de fora; dia sem contato vem vazio
  assert.deepEqual(await doDia(BRUNO, '2026-09-10'), [{ hora: '10:00', tipo: 'reuniao', lead: 'Padaria Aurora' }])
  assert.deepEqual(await doDia(BRUNO, '2026-09-09'), [])
})

test('Calendário: uma empresa não vê a outra, o administrador vê a que pedir e quem está fora recebe nada', async () => {
  const { A, B, b } = await calendarioPronto()
  assert.deepEqual(await porDia(GUI, ...PERIODO), [{ dia: '2026-09-08', contatos: 1 }])
  assert.deepEqual(await doDia(GUI, '2026-09-08'), [{ hora: '12:00', tipo: 'ligacao', lead: 'Clínica da Empresa B' }])
  // o membro pedindo a outra empresa não recebe nada
  assert.deepEqual(await porDia(GUI, ...PERIODO, A), [])
  assert.deepEqual(await doDia(GUI, '2026-09-08', A), [])
  assert.deepEqual(await porDia(BRUNO, ...PERIODO, B), [])
  // a administradora vê a empresa que pedir; com duas empresas, tem de dizer qual
  assert.deepEqual(await porDia(ANA, ...PERIODO, B), [{ dia: '2026-09-08', contatos: 1 }])
  assert.equal((await doDia(ANA, '2026-09-08', A)).length, 4)
  assert.deepEqual(await porDia(ANA, ...PERIODO), [])
  // desativado e quem não é da equipe não recebem nada, nem dizendo a empresa
  for (const fora of [CARLA, DANI]) {
    assert.deepEqual(await porDia(fora, ...PERIODO, A), [])
    assert.deepEqual(await doDia(fora, '2026-09-08', A), [])
  }
  await b.exec('set role anon')
  try {
    await assert.rejects(b.query('select * from public.contatos_por_dia(null, null)'), /permission denied/)
    await assert.rejects(b.query(`select * from public.contatos_do_dia('2026-09-08')`), /permission denied/)
  } finally {
    await b.exec('reset role')
  }
})
