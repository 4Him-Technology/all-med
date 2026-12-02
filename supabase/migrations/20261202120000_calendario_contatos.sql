-- Calendário dos contatos no Painel (pedido do Filipe em 02/12/2026): no lugar do mapa de calor de dia da semana por
-- hora, um calendário com uma caixa por dia, mais azul quanto mais contatos; o clique no dia abre a lista do que foi feito.
-- Duas funções novas; a public.painel_gerencial não muda (o site chama as três juntas, e o "ritmo" dela fica sem uso).
-- A regra é a do ritmo do Painel (20261116210000_excluir_atendimento.sql): só registro manual (a mudança de etapa não
-- conta), sem o excluído, dos leads da empresa (arquivados inclusive), com o dia no horário de São Paulo. O acesso também:
-- a empresa pedida ou, sem ela, a de quem está logado; abre para o membro ativo dela e para o administrador, e os outros
-- não recebem nada.
-- A lista do dia leva a hora, o tipo e o nome do lead, sem o texto do registro: o Painel abre para todo membro ativo,
-- mesmo sem Kanban e Leads, e o texto pode ter dado pessoal.
-- Sem índice novo: o atendimentos_lead_data_idx (lead_id, data desc) já serve aos dois filtros (lead da empresa e data).
-- Pode rodar mais de uma vez.
--
-- Rollback (primeiro o site volta à versão anterior, que não chama estas funções):
-- drop function public.contatos_do_dia(date, uuid);
-- drop function public.contatos_por_dia(timestamptz, timestamptz, uuid);

-- quantos contatos em cada dia do período; só os dias com contato (o site desenha os outros vazios).
-- Sem início, desde o começo; sem fim, até agora, como no Painel.
create or replace function public.contatos_por_dia(p_de timestamptz default null, p_ate timestamptz default null, p_empresa uuid default null)
returns table (dia date, contatos int)
language sql stable security definer
set search_path = ''
as $fn$
  select (a.data at time zone 'America/Sao_Paulo')::date, count(*)::int
  from public.atendimentos a
  join public.leads l on l.id = a.lead_id
  where l.empresa_id = coalesce(p_empresa, crm.empresa_padrao())
    and ((select crm.admin()) or l.empresa_id = (select crm.minha_empresa()))
    and a.tipo <> 'status' and a.deleted_at is null
    and a.data >= coalesce(p_de, '-infinity') and a.data <= coalesce(p_ate, now())
  group by 1
  order by 1
$fn$;
-- no Supabase a função nova em public já nasce liberada para anon: tira de todos e devolve só para quem está logado
revoke all on function public.contatos_por_dia(timestamptz, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.contatos_por_dia(timestamptz, timestamptz, uuid) to authenticated;

-- o que foi feito num dia (de São Paulo), em ordem de horário: a hora informada na ficha, o tipo e o nome do lead
create or replace function public.contatos_do_dia(p_dia date, p_empresa uuid default null)
returns table (hora text, tipo public.atendimento_tipo, lead text)
language sql stable security definer
set search_path = ''
as $fn$
  select to_char(a.data at time zone 'America/Sao_Paulo', 'HH24:MI'), a.tipo, l.nome
  from public.atendimentos a
  join public.leads l on l.id = a.lead_id
  where l.empresa_id = coalesce(p_empresa, crm.empresa_padrao())
    and ((select crm.admin()) or l.empresa_id = (select crm.minha_empresa()))
    and a.tipo <> 'status' and a.deleted_at is null
    -- da meia-noite à meia-noite de São Paulo, em intervalo, para o índice por data servir
    and a.data >= (p_dia::timestamp at time zone 'America/Sao_Paulo')
    and a.data < ((p_dia + 1)::timestamp at time zone 'America/Sao_Paulo')
  order by a.data, l.nome
$fn$;
revoke all on function public.contatos_do_dia(date, uuid) from public, anon, authenticated;
grant execute on function public.contatos_do_dia(date, uuid) to authenticated;
