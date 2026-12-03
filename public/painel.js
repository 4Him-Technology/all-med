// Aba Painel: períodos, comparações e textos, sem DOM (testado em test/painel.test.js).
// Os números chegam prontos do banco (public.painel_gerencial); aqui só se escolhe o período e se escreve o que eles dizem.

const numero = (n) => n.toLocaleString('pt-BR')
const plural = (n, um, varios) => `${numero(n)} ${n === 1 ? um : varios}`

// rotulo vai no botão; frase entra nos textos dos quadros; anteriores diz com o que se compara
export const PERIODOS = {
  7: { rotulo: '7 dias', frase: 'nos últimos 7 dias', anteriores: '7 dias anteriores', dias: 7 },
  30: { rotulo: '30 dias', frase: 'nos últimos 30 dias', anteriores: '30 dias anteriores', dias: 30 },
  90: { rotulo: '90 dias', frase: 'nos últimos 90 dias', anteriores: '90 dias anteriores', dias: 90 },
  365: { rotulo: '12 meses', frase: 'nos últimos 12 meses', anteriores: '12 meses anteriores', dias: 365 },
  tudo: { rotulo: 'Desde o começo', frase: 'desde o começo', anteriores: null, dias: null },
}

// "Últimos 7 dias" é hoje mais os 6 dias anteriores, a partir da meia-noite; o fim é sempre agora (o banco usa now())
export function periodo(chave, agora = new Date()) {
  const c = Object.hasOwn(PERIODOS, chave) ? String(chave) : '30'
  const { dias } = PERIODOS[c]
  const de = dias && new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - (dias - 1)).toISOString()
  return { chave: c, ...PERIODOS[c], de: de || null, ate: null }
}

// diferença em número, não em porcentagem: com poucos leads, "+100%" pode ser um lead a mais.
// O texto é curto porque vai embaixo de cada número; com o que se compara, a tela diz uma vez só
export function comparar(atual, anterior) {
  if (anterior == null) return null
  const d = atual - anterior
  if (!d) return { sentido: 'igual', texto: 'igual' }
  return { sentido: d > 0 ? 'subiu' : 'caiu', texto: `${numero(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'}` }
}

export function taxa(n, total) {
  if (!total) return null
  const p = (n / total) * 100
  return `${p.toLocaleString('pt-BR', { maximumFractionDigits: p > 0 && p < 1 ? 1 : 0 })}%`
}

// conversão de cada etapa a partir da anterior (a primeira não tem de onde converter)
export const conversoes = (etapas) => etapas.map((e, i) => ({ ...e, taxa: i && etapas[i - 1].leads ? e.leads / etapas[i - 1].leads : null }))

export function duracao(horas) {
  if (horas == null) return null
  if (horas < 1) return 'menos de 1 h'
  if (horas < 48) return `${Math.round(horas)} h`
  return `${(horas / 24).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias`
}

export const semContato = ({ dias, nunca }) => (nunca ? `nunca teve contato, entrou há ${plural(dias, 'dia', 'dias')}` : `${plural(dias, 'dia', 'dias')} sem contato`)

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
// o banco manda o início do dia, da semana ou do mês como 'AAAA-MM-DD', já no horário de São Paulo
export function rotuloBalde(inicio, unidade) {
  const [a, m, d] = inicio.split('-')
  if (unidade === 'month') return `${MESES[m - 1]}/${a.slice(2)}`
  return `${unidade === 'week' ? 'sem. ' : ''}${d}/${m}`
}

export const parados = (faixas) => faixas.de_8_a_14 + faixas.de_15_a_30 + faixas.mais_de_30

// tom do mapa de calor, de 1 a 5, pela parte do maior valor; zero fica 0 (sem cor), para não parecer pouco o que é nada
export const nivel = (v, max) => (v > 0 && max > 0 ? Math.min(5, Math.max(1, Math.ceil((v / max) * 5))) : 0)

// ---------- mapa dos contatos (o mapa de contribuições do GitHub) ----------
// Os dias vão como 'AAAA-MM-DD' e as contas de data em UTC, para o fuso do navegador não mudar o dia nem o dia da semana
const SP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })
const DATA_LONGA = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const utc = (dia) => new Date(`${dia}T00:00:00Z`)
const iso = (d) => d.toISOString().slice(0, 10)

// o dia de um instante no horário de São Paulo, o mesmo que o banco usa
export const diaSp = (instante) => SP.format(new Date(instante))

export const rotuloDia = (dia) => `${DIAS_SEMANA[utc(dia).getUTCDay()]}, ${dia.slice(8, 10)}/${dia.slice(5, 7)}`
export const dataLonga = (dia) => DATA_LONGA.format(utc(dia))

const domingo = (dia) => {
  const d = utc(dia)
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  return d
}

// a primeira coluna do mapa: o domingo 52 semanas antes da semana de hoje, para dar 53 colunas, como no GitHub
export function inicioMapa(hoje) {
  const d = domingo(hoje)
  d.setUTCDate(d.getUTCDate() - 52 * 7)
  return iso(d)
}

// uma coluna por semana, de domingo a sábado, até hoje (dia depois de hoje não entra); com `desde` antes disso
// ("Desde o começo" com mais de um ano), começa na semana dele. O mês abreviado vai na coluna da semana que tem o dia 1,
// menos na última coluna, onde o nome não cabe. O banco manda só os dias com contato; o resto fica com zero
export function mapaContatos(hoje, contagens, desde = null) {
  const por = new Map(contagens.map((c) => [c.dia, c.contatos]))
  const ano = inicioMapa(hoje)
  const inicio = desde && desde < ano ? iso(domingo(desde)) : ano
  const semanas = []
  const meses = []
  for (const d = utc(inicio); iso(d) <= hoje; ) {
    const semana = []
    for (let i = 0; i < 7 && iso(d) <= hoje; i++, d.setUTCDate(d.getUTCDate() + 1)) {
      const dia = iso(d)
      if (dia.endsWith('-01')) meses.push({ semana: semanas.length, rotulo: MESES[d.getUTCMonth()] })
      semana.push({ dia, contatos: por.get(dia) ?? 0 })
    }
    semanas.push(semana)
  }
  return { inicio, semanas, meses: meses.filter((m) => m.semana < semanas.length - 1) }
}

// dias com contato, total, média por dia trabalhado (uma casa) e o dia mais forte (no empate, o primeiro)
export function resumoDias(contagens) {
  const total = contagens.reduce((s, c) => s + c.contatos, 0)
  const forte = contagens.reduce((f, c) => (!f || c.contatos > f.contatos ? c : f), null)
  return { ativos: contagens.length, total, media: contagens.length ? Math.round((total / contagens.length) * 10) / 10 : 0, forte }
}

// ---------- contatos por hora do dia ----------
// O banco manda o período por dia da semana e hora (ritmo); aqui se soma cada hora, de 0h a 23h, e acha a mais forte
// (no empate, a primeira)
export function porHora(ritmo) {
  const horas = Array(24).fill(0)
  for (const c of ritmo) horas[c.hora] += c.contatos
  const total = horas.reduce((s, n) => s + n, 0)
  return { horas, total, forte: total ? horas.indexOf(Math.max(...horas)) : null }
}
