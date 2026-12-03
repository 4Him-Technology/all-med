// Contas e textos da aba Painel, sem DOM (os números vêm prontos do banco: public.painel_gerencial)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { comparar, conversoes, dataLonga, diaSp, duracao, inicioMapa, mapaContatos, nivel, PERIODOS, periodo, porHora, resumoDias, rotuloBalde, rotuloDia, semContato, taxa } from '../public/painel.js'

const agora = new Date(2026, 10, 12, 15, 30) // 12/11/2026 15:30, hora local

test('período: começa à meia-noite de N-1 dias atrás e vai até agora; "Desde o começo" não tem início', () => {
  assert.deepEqual(Object.keys(PERIODOS), ['7', '30', '90', '365', 'tudo'])
  assert.equal(PERIODOS['7'].frase, 'nos últimos 7 dias')
  assert.equal(periodo('7', agora).de, new Date(2026, 10, 6).toISOString())
  assert.equal(periodo('30', agora).de, new Date(2026, 9, 14).toISOString())
  assert.equal(periodo('7', agora).ate, null)
  assert.equal(periodo('tudo', agora).de, null)
  // chave desconhecida (link velho, endereço digitado) cai nos 30 dias
  assert.equal(periodo('abc', agora).chave, '30')
})

test('comparação com o período anterior em número absoluto, porque com poucos leads a porcentagem engana; o texto é curto', () => {
  assert.deepEqual(comparar(48, 36), { sentido: 'subiu', texto: '12 a mais' })
  assert.deepEqual(comparar(1, 3), { sentido: 'caiu', texto: '2 a menos' })
  assert.deepEqual(comparar(5, 5), { sentido: 'igual', texto: 'igual' })
  assert.equal(comparar(5, undefined), null)
})

test('conversão de uma etapa para a seguinte; etapa anterior vazia não tem taxa', () => {
  const etapas = [{ status: 'novo', leads: 10 }, { status: 'contato', leads: 4 }, { status: 'qualificado', leads: 0 }, { status: 'proposta', leads: 0 }]
  assert.deepEqual(conversoes(etapas).map((e) => e.taxa), [null, 0.4, 0, null])
  assert.equal(taxa(1, 3), '33%')
  assert.equal(taxa(0, 0), null)
  assert.equal(taxa(2, 2000), '0,1%')
})

test('duração em horas até 2 dias, depois em dias', () => {
  assert.equal(duracao(0.4), 'menos de 1 h')
  assert.equal(duracao(16.5), '17 h')
  assert.equal(duracao(47.9), '48 h')
  assert.equal(duracao(60), '2,5 dias')
  assert.equal(duracao(null), null)
})

test('lead parado: há quantos dias sem contato, ou que nunca teve contato', () => {
  assert.equal(semContato({ dias: 1, nunca: false }), '1 dia sem contato')
  assert.equal(semContato({ dias: 63, nunca: false }), '63 dias sem contato')
  assert.equal(semContato({ dias: 9, nunca: true }), 'nunca teve contato, entrou há 9 dias')
})

test('rótulo do dia, da semana ou do mês no eixo do gráfico', () => {
  assert.equal(rotuloBalde('2026-09-08', 'day'), '08/09')
  assert.equal(rotuloBalde('2026-09-07', 'week'), 'sem. 07/09')
  assert.equal(rotuloBalde('2026-09-01', 'month'), 'set/26')
})

test('mapa de calor: zero fica sem cor; o resto vai do tom 1 ao 5 pela parte do maior valor', () => {
  assert.deepEqual([0, 1, 2, 5, 10].map((v) => nivel(v, 10)), [0, 1, 1, 3, 5])
  assert.equal(nivel(3, 0), 0)
  // acima do maior (célula pequena que ficou fora da referência) fica no tom mais escuro
  assert.equal(nivel(20, 10), 5)
})

test('mapa dos contatos: o dia de um instante no horário de São Paulo, qualquer que seja o fuso do navegador', () => {
  // 02h30 UTC do dia 2 foram 23h30 do dia 1 em São Paulo
  assert.equal(diaSp('2026-12-02T02:30:00Z'), '2026-12-01')
  assert.equal(diaSp('2026-12-02T03:00:00+00:00'), '2026-12-02')
})

test('mapa dos contatos: 53 semanas até hoje, como no GitHub; cada coluna é uma semana de domingo a sábado', () => {
  // quinta 03/12/2026: a semana de hoje começou no domingo 29/11; 52 semanas antes, domingo 30/11/2025
  assert.equal(inicioMapa('2026-12-03'), '2025-11-30')
  const m = mapaContatos('2026-12-03', [{ dia: '2025-11-30', contatos: 2 }, { dia: '2026-12-02', contatos: 5 }])
  assert.equal(m.inicio, '2025-11-30')
  assert.equal(m.semanas.length, 53)
  assert.deepEqual(m.semanas[0][0], { dia: '2025-11-30', contatos: 2 })
  // toda coluna começa no domingo e as cheias têm os sete dias
  assert.ok(m.semanas.every((s) => new Date(`${s[0].dia}T00:00:00Z`).getUTCDay() === 0))
  assert.ok(m.semanas.slice(0, -1).every((s) => s.length === 7))
  assert.deepEqual(m.semanas[0].map((d) => d.dia.slice(8)), ['30', '01', '02', '03', '04', '05', '06'])
  // dia sem contato fica com zero; a última coluna para em hoje (quinta), sem sexta nem sábado
  assert.deepEqual(m.semanas.at(-1), [
    { dia: '2026-11-29', contatos: 0 },
    { dia: '2026-11-30', contatos: 0 },
    { dia: '2026-12-01', contatos: 0 },
    { dia: '2026-12-02', contatos: 5 },
    { dia: '2026-12-03', contatos: 0 },
  ])
})

test('mapa dos contatos: dias depois de hoje não aparecem, nem no sábado nem no domingo', () => {
  // sábado: a última coluna vem cheia
  assert.equal(mapaContatos('2026-12-05', []).semanas.at(-1).length, 7)
  // domingo: começa uma coluna nova, só com hoje
  const dom = mapaContatos('2026-12-06', [])
  assert.equal(dom.inicio, '2025-12-07')
  assert.equal(dom.semanas.length, 53)
  assert.deepEqual(dom.semanas.at(-1), [{ dia: '2026-12-06', contatos: 0 }])
})

test('mapa dos contatos: o mês abreviado vai na coluna da semana em que ele começa', () => {
  const m = mapaContatos('2026-12-03', [])
  // 01/12/2025 é segunda (coluna 0) e 01/01/2026 é quinta (coluna 4)
  assert.deepEqual(m.meses.slice(0, 3), [{ semana: 0, rotulo: 'dez' }, { semana: 4, rotulo: 'jan' }, { semana: 9, rotulo: 'fev' }])
  assert.deepEqual(m.meses.map((x) => x.rotulo), ['dez', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov'])
  // 01/12/2026 cai na última coluna: sem espaço para o nome, fica sem rótulo
  assert.ok(m.meses.every((x) => x.semana < 52))
  // cada mês na semana que tem o dia 1
  for (const x of m.meses) assert.ok(m.semanas[x.semana].some((d) => d.dia.endsWith('-01')))
})

test('mapa dos contatos: "Desde o começo" com mais de um ano cobre o período todo; com menos, fica o ano', () => {
  // sábado 15/06/2024: a primeira coluna é a semana dele, a partir do domingo 09/06
  const longo = mapaContatos('2026-12-03', [], '2024-06-15')
  assert.equal(longo.inicio, '2024-06-09')
  assert.equal(longo.semanas[0][0].dia, '2024-06-09')
  assert.equal(longo.semanas.at(-1).at(-1).dia, '2026-12-03')
  assert.ok(longo.semanas.length > 53)
  assert.equal(mapaContatos('2026-12-03', [], '2026-05-01').inicio, '2025-11-30')
})

test('mapa dos contatos: resumo dos dias com contato, a média por dia trabalhado e o dia mais forte', () => {
  assert.deepEqual(resumoDias([{ dia: '2026-11-30', contatos: 3 }, { dia: '2026-12-02', contatos: 2 }, { dia: '2026-12-03', contatos: 3 }]), {
    ativos: 3,
    total: 8,
    media: 2.7,
    // empate: fica o primeiro
    forte: { dia: '2026-11-30', contatos: 3 },
  })
  assert.deepEqual(resumoDias([]), { ativos: 0, total: 0, media: 0, forte: null })
  assert.equal(rotuloDia('2026-11-30'), 'segunda, 30/11')
  assert.equal(rotuloDia('2026-12-06'), 'domingo, 06/12')
  assert.equal(dataLonga('2026-12-01'), 'terça-feira, 1 de dezembro de 2026')
})

test('contatos por hora: soma os dias da semana de cada hora, de 0h a 23h, e a hora mais forte (no empate, a primeira)', () => {
  const ritmo = [
    { dia: 1, hora: 9, contatos: 2 },
    { dia: 3, hora: 9, contatos: 1 },
    { dia: 2, hora: 14, contatos: 3 },
    { dia: 7, hora: 0, contatos: 1 },
    { dia: 5, hora: 23, contatos: 2 },
  ]
  const h = porHora(ritmo)
  assert.equal(h.horas.length, 24)
  assert.equal(h.horas[9], 3)
  assert.equal(h.horas[14], 3)
  assert.equal(h.horas[0], 1)
  assert.equal(h.horas[23], 2)
  assert.equal(h.horas[12], 0)
  assert.equal(h.total, 9)
  assert.equal(h.forte, 9)
  assert.deepEqual(porHora([]), { horas: Array(24).fill(0), total: 0, forte: null })
})
