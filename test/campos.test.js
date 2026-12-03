import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  avisoExclusaoEmpresa,
  avisoKanban,
  buscaMaps,
  camposEmpresa,
  camposLead,
  cnpjValido,
  empresaInicial,
  exclusaoEmpresa,
  formatarCnpj,
  mensagemErro,
  quemPerdeAcesso,
  resumoBusca,
  TEMPERATURAS_KANBAN,
  termoBusca,
  ultimoContato,
} from '../public/campos.js'

test('CNPJ: confere os dois dígitos verificadores, também no formato com letras da Receita (o mesmo que o banco confere)', () => {
  for (const c of ['11222333000181', '98765432000198', '45678901000175', '12ABC34501DE35']) assert.equal(cnpjValido(c), true, c)
  for (const c of ['11222333000182', '00000000000000', '11111111111111', '11.222.333/0001-81', '12abc34501de35', '1122233300018', '12ABC34501DE3X', '', null]) assert.equal(cnpjValido(c), false, String(c))
  assert.equal(formatarCnpj('11222333000181'), '11.222.333/0001-81')
  assert.equal(formatarCnpj('12ABC34501DE35'), '12.ABC.345/01DE-35')
})

test('cadastro da empresa: o formulário vira as colunas, com o CNPJ e o CEP só com os caracteres que o banco guarda', () => {
  assert.deepEqual(camposEmpresa({ nome: ' Clínica B ', razao_social: '', cnpj: '12.abc.345/01de-35', cep: '01001-000', uf: 'SP', observacoes: '  ' }), {
    nome: 'Clínica B',
    razao_social: null,
    cnpj: '12ABC34501DE35',
    cep: '01001000',
    uf: 'SP',
    observacoes: null,
  })
  // vazio continua vazio (limpar o campo na edição grava null)
  assert.deepEqual(camposEmpresa({ cnpj: ' ', cep: '' }), { cnpj: null, cep: null })
})

test('excluir empresa: só a empresa aberta agora, e nunca a única ativa', () => {
  const allMed = { id: 'a', nome: 'All Med', deleted_at: null }
  const b = { id: 'b', nome: 'Empresa B', deleted_at: null }
  const excluida = { id: 'c', nome: 'Empresa C', deleted_at: '2026-11-16T12:00:00Z' }
  // dentro da Empresa B, com outra ativa: pode, com o nome que está no banco agora (renomeada na mesma janela)
  assert.deepEqual(exclusaoEmpresa({ empresas: [allMed, { ...b, nome: 'Clínica B' }], atualId: 'b', id: 'b' }), { empresa: { ...b, nome: 'Clínica B' } })
  // outra empresa que não a aberta: diz como fazer
  assert.deepEqual(exclusaoEmpresa({ empresas: [allMed, b], atualId: 'a', id: 'b' }), { motivo: 'Para excluir Empresa B, entre nela (Trocar, no topo) e abra Empresas de novo.' })
  // na tela de escolha (nenhuma aberta) também
  assert.deepEqual(exclusaoEmpresa({ empresas: [allMed, b], atualId: null, id: 'a' }), { motivo: 'Para excluir All Med, entre nela (Trocar, no topo) e abra Empresas de novo.' })
  // a única ativa não sai: sem nenhuma, ninguém entra no sistema
  assert.deepEqual(exclusaoEmpresa({ empresas: [allMed, excluida], atualId: 'a', id: 'a' }), { motivo: 'All Med é a única empresa ativa e não pode ser excluída.' })
})

test('excluir empresa: a confirmação conta quem perde o acesso (membro ativo; o administrador segue nas outras)', () => {
  const admin = { papel: 'admin', ativo: true }
  const membro = { papel: 'membro', ativo: true }
  const desativado = { papel: 'membro', ativo: false }
  assert.equal(quemPerdeAcesso([admin, membro, membro, desativado]), '2 pessoas da equipe dela perdem o acesso ao sistema na hora.')
  assert.equal(quemPerdeAcesso([admin, membro]), '1 pessoa da equipe dela perde o acesso ao sistema na hora.')
  assert.equal(quemPerdeAcesso([admin, desativado]), 'Ninguém perde o acesso: ela não tem membros ativos.')
  // a equipe não carregou: a frase não inventa número
  assert.equal(quemPerdeAcesso(null), 'Quem é dela perde o acesso ao sistema na hora.')
})

test('excluir empresa: a janela diz quantos leads e quem perde o acesso, e que nada é apagado', () => {
  const guardado = 'Nada é apagado: a empresa e os dados dela (leads, histórico, mapa e clientes ativos) ficam guardados no CRM online, e dá para trazê-la de volta.'
  const membros = [{ papel: 'membro', ativo: true }]
  assert.deepEqual(avisoExclusaoEmpresa({ leads: 1234, membros }), ['Ela tem 1.234 leads.', '1 pessoa da equipe dela perde o acesso ao sistema na hora.', guardado])
  assert.equal(avisoExclusaoEmpresa({ leads: 1, membros })[0], 'Ela tem 1 lead.')
  assert.equal(avisoExclusaoEmpresa({ leads: 0, membros })[0], 'Ela não tem leads.')
  // a contagem não veio: não inventa número
  assert.equal(avisoExclusaoEmpresa({ leads: null, membros: null })[0], 'Não foi possível contar os leads dela agora.')
})

test('empresa depois do login: o membro entra direto na dele; o administrador escolhe, a não ser que já tenha escolhido nesta aba', () => {
  const allMed = { id: 'a', nome: 'All Med', deleted_at: null }
  const b = { id: 'b', nome: 'Empresa B', deleted_at: null }
  const excluida = { id: 'c', nome: 'Empresa C', deleted_at: '2026-11-16T12:00:00Z' }
  // o membro não escolhe nada, nem com uma escolha de outra conta guardada na aba
  assert.deepEqual(empresaInicial({ empresas: [allMed], admin: false, guardada: 'b' }), { empresa: allMed, opcoes: [] })
  // membro de empresa excluída (o banco não devolve nenhuma): nem entra nem escolhe
  assert.deepEqual(empresaInicial({ empresas: [], admin: false, guardada: null }), { empresa: null, opcoes: [] })
  // o administrador vê os botões sempre, mesmo com uma empresa só; a excluída não aparece
  assert.deepEqual(empresaInicial({ empresas: [allMed], admin: true, guardada: null }), { empresa: null, opcoes: [allMed] })
  assert.deepEqual(empresaInicial({ empresas: [allMed, b, excluida], admin: true, guardada: null }), { empresa: null, opcoes: [allMed, b] })
  assert.deepEqual(empresaInicial({ empresas: [allMed, b], admin: true, guardada: 'b' }), { empresa: b, opcoes: [allMed, b] })
  // a escolha guardada de uma empresa excluída não vale: volta para os botões
  assert.deepEqual(empresaInicial({ empresas: [allMed, b, excluida], admin: true, guardada: 'c' }), { empresa: null, opcoes: [allMed, b] })
  // quem recebe mais de uma empresa escolhe, mesmo sem o papel de administrador carregado: nunca cai na primeira sem ver
  assert.deepEqual(empresaInicial({ empresas: [allMed, b], admin: false, guardada: null }), { empresa: null, opcoes: [allMed, b] })
})

test('converte o formulário para as colunas do Supabase', () => {
  assert.deepEqual(camposLead({ nome: ' Clínica ', site: '', emails: 'a@b.com, ,c@d.com', temperatura: '' }), {
    nome: 'Clínica',
    site: null,
    emails: ['a@b.com', 'c@d.com'],
    temperatura: null,
  })
})

test('limpa o termo de busca antes de montar o filtro do PostgREST', () => {
  assert.equal(termoBusca('dentista,nome.eq.x)'), 'dentista nome.eq.x')
  assert.equal(termoBusca('100%*'), '100')
  assert.equal(termoBusca(null), '')
})

test('último contato: hoje com a hora, ontem, a data, ou nada', () => {
  const agora = new Date(2026, 9, 28, 15, 0)
  assert.equal(ultimoContato(new Date(2026, 9, 28, 9, 12).toISOString(), agora), 'hoje, 09:12')
  assert.equal(ultimoContato(new Date(2026, 9, 27, 23, 50).toISOString(), agora), 'ontem')
  assert.equal(ultimoContato(new Date(2026, 9, 25, 10, 0).toISOString(), agora), '25/10/2026')
  assert.equal(ultimoContato(null, agora), null)
})

test('busca do Maps: cada ramo vira um termo na cidade, com o bairro quando houver', () => {
  assert.deepEqual(buscaMaps({ ramos: ' dentista, clínica odontológica,, dentista ', cidade: ' Campinas - SP ', bairro: '' }), {
    nome: 'dentista, clínica odontológica · Campinas - SP',
    keywords: ['dentista em Campinas - SP', 'clínica odontológica em Campinas - SP'],
  })
  assert.deepEqual(buscaMaps({ ramos: 'ortopedista', cidade: 'São José do Rio Preto - SP', bairro: 'Centro' }).keywords, [
    'ortopedista em Centro, São José do Rio Preto - SP',
  ])
})

test('resumo do cartão da busca; só a busca em andamento precisa da hora de início', () => {
  assert.equal(resumoBusca({ status: 'importado', encontrados: 12, enviados: 3 }), '12 encontradas · 3 no kanban')
  assert.equal(resumoBusca({ status: 'importado', encontrados: 1, enviados: 0 }), '1 encontrada')
  assert.equal(resumoBusca({ status: 'importado', encontrados: 0, enviados: 0 }), 'nenhuma empresa encontrada')
  assert.equal(resumoBusca({ status: 'pendente', created_at: '2026-11-10T13:05:00Z' }), 'esperando a vez')
  assert.equal(resumoBusca({ status: 'falhou', created_at: '2026-11-10T13:05:00Z' }), 'a busca parou com erro')
  assert.match(resumoBusca({ status: 'executando', created_at: '2026-11-10T13:05:00Z' }), /^começou às \d{2}:\d{2}$/)
})

test('aviso do kanban: o corte dos 1000 leads e, com o filtro de temperatura ligado, quantos ele mostra e como ver todos', () => {
  assert.equal(avisoKanban({ temperatura: '', total: 50, cortado: false, limite: 1000 }), null)
  assert.equal(avisoKanban({ temperatura: '', total: 1000, cortado: true, limite: 1000 }), 'Mostrando os 1000 leads mexidos mais recentemente. Use a aba Leads para ver todos.')
  assert.equal(avisoKanban({ temperatura: 'quente', total: 12, cortado: false, limite: 1000 }), 'Mostrando 12 leads quentes. Clique de novo em Quentes para ver todos.')
  assert.equal(avisoKanban({ temperatura: 'frio', total: 1, cortado: false, limite: 1000 }), 'Mostrando 1 lead frio. Clique de novo em Frios para ver todos.')
  assert.equal(avisoKanban({ temperatura: 'morno', total: 1000, cortado: true, limite: 1000 }), 'Mostrando os 1000 leads mornos mexidos mais recentemente. Use a aba Leads para ver todos.')
  // filtro sem nenhum lead: a tela mostra o aviso de vazio, não "Mostrando 0"
  assert.equal(avisoKanban({ temperatura: 'quente', total: 0, cortado: false, limite: 1000 }), null)
  assert.deepEqual(TEMPERATURAS_KANBAN, { quente: 'Quentes', morno: 'Mornos', frio: 'Frios' })
})

test('traduz os erros do banco para mensagens da tela', () => {
  assert.equal(mensagemErro({ code: '23505' }), 'Essa empresa já está no CRM')
  assert.equal(mensagemErro({ code: 'XX', message: 'outro' }), 'outro')
})
