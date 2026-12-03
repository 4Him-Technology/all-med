-- Cadastro da empresa e exclusão com cuidado (pedido do Filipe em 17/11/2026: "para cadastrar, deve pegar mais
-- informações da empresa e para excluir deve aparecer um popup de confirmação"). Campos escolhidos por ele em 03/12/2026,
-- só o nome obrigatório: razão social, CNPJ, telefone, e-mail, endereço (rua e número, complemento, bairro, CEP, cidade
-- e UF), responsável com telefone e e-mail, e observações.
-- - Só o administrador grava (as policies de insert e update de public.empresas já pedem crm.admin()) e só ele lê o
--   cadastro, pela função public.empresas_cadastro(). O membro passa a ler só o id, o nome e as datas da empresa dele,
--   que é o que a tela usa para entrar.
-- - CNPJ conferido pelos dígitos verificadores, também no formato com letras que a Receita usa desde julho de 2026, e
--   único entre as empresas ativas (a excluída o deixa livre, como o nome).
-- - Empresa excluída fecha também as telas de quem é dela (achado na conferência de 17/11/2026): crm.pode() e
--   crm.membro_ativo() olhavam só o membro, então public.minhas_telas() continuava devolvendo as telas, e a API do PC,
--   que confere essa lista e não os dados, deixava usar a Prospecção e as buscas do Google. O administrador, que não é
--   de uma empresa, segue igual. Trazer a empresa de volta (deleted_at = null) devolve as telas.
-- Roda de novo sem erro: o SQL Editor não guarda o que já rodou.
--
-- Voltar atrás (SQL Editor): copie as linhas abaixo sem o "-- " do começo, rode, e depois reverta o PR. A primeira guarda
-- o cadastro numa cópia fora do alcance do site (crm.empresas_copia), porque tirar as colunas apaga o que estava nelas.
-- Rode isto antes de voltar a migration de várias empresas, porque as funções de acesso daqui leem public.empresas.
-- Testado em test/crm-sql.test.js.
-- create table crm.empresas_copia as select * from public.empresas;
-- revoke all on crm.empresas_copia from public, anon, authenticated;
-- drop function public.empresas_cadastro();
-- alter table public.empresas drop column razao_social, drop column cnpj, drop column telefone, drop column email, drop column endereco, drop column complemento, drop column bairro, drop column cep, drop column cidade, drop column uf, drop column responsavel, drop column responsavel_telefone, drop column responsavel_email, drop column observacoes;
-- drop function crm.cnpj_valido(text);
-- grant select on public.empresas to authenticated;
-- create or replace function crm.membro_ativo() returns boolean language sql stable security definer set search_path = '' as $fn$ select exists (select 1 from public.membros where user_id = (select auth.uid()) and ativo) $fn$;
-- create or replace function crm.pode(variadic telas public.tela[]) returns boolean language sql stable security definer set search_path = '' as $fn$ select exists (select 1 from public.membros m where m.user_id = (select auth.uid()) and m.ativo and (m.papel = 'admin' or exists (select 1 from public.membro_telas t where t.user_id = m.user_id and t.tela = any (telas)))) $fn$;

-- ---------- CNPJ ----------
-- 14 caracteres: 12 letras maiúsculas ou números e 2 dígitos verificadores (módulo 11, cada caractere vale o código
-- ASCII menos 48, então os números valem eles mesmos). Todos iguais não vale. A tela tira pontos, barra e traço antes.
create or replace function crm.cnpj_valido(c text) returns boolean
language sql immutable set search_path = '' as $fn$
  select case
    when c !~ '^[0-9A-Z]{12}[0-9]{2}$' or c ~ '^(.)\1{13}$' then false
    else (
      with v as (select i, ascii(substr(c, i, 1)) - 48 as n from generate_series(1, 13) i),
      soma as (
        select sum(n * (array[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])[i]) filter (where i <= 12) as s1,
               sum(n * (array[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])[i]) as s2
        from v
      )
      select substr(c, 13, 1)::int = case when s1 % 11 < 2 then 0 else 11 - s1 % 11 end
         and substr(c, 14, 1)::int = case when s2 % 11 < 2 then 0 else 11 - s2 % 11 end
      from soma
    )
  end
$fn$;

-- ---------- cadastro ----------
-- vazio é null (a tela manda null no campo apagado), por isso os textos pedem ao menos 1 caractere
alter table public.empresas
  add column if not exists razao_social text check (char_length(btrim(razao_social)) between 1 and 200),
  add column if not exists cnpj text check (crm.cnpj_valido(cnpj)),
  add column if not exists telefone text check (char_length(btrim(telefone)) between 1 and 50),
  add column if not exists email text check (char_length(email) <= 200 and crm.emails_validos(array[email])),
  add column if not exists endereco text check (char_length(btrim(endereco)) between 1 and 200),
  add column if not exists complemento text check (char_length(btrim(complemento)) between 1 and 100),
  add column if not exists bairro text check (char_length(btrim(bairro)) between 1 and 100),
  add column if not exists cep text check (cep ~ '^[0-9]{8}$'),
  add column if not exists cidade text check (char_length(btrim(cidade)) between 1 and 100),
  add column if not exists uf text check (uf in ('AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO')),
  add column if not exists responsavel text check (char_length(btrim(responsavel)) between 1 and 100),
  add column if not exists responsavel_telefone text check (char_length(btrim(responsavel_telefone)) between 1 and 50),
  add column if not exists responsavel_email text check (char_length(responsavel_email) <= 200 and crm.emails_validos(array[responsavel_email])),
  add column if not exists observacoes text check (char_length(observacoes) <= 2000);

comment on column public.empresas.nome is 'Nome fantasia: o que aparece no topo e na escolha de empresas.';
comment on column public.empresas.telefone is 'Sensível quando a empresa é de uma pessoa só (empresário individual).';
comment on column public.empresas.email is 'Sensível quando a empresa é de uma pessoa só (empresário individual).';
comment on column public.empresas.responsavel is 'Sensível: dado pessoal (LGPD). Nome da pessoa de contato na empresa; só o administrador lê.';
comment on column public.empresas.responsavel_telefone is 'Sensível: dado pessoal (LGPD). Telefone do responsável; só o administrador lê.';
comment on column public.empresas.responsavel_email is 'Sensível: dado pessoal (LGPD). E-mail do responsável; só o administrador lê.';

-- regra de unicidade: o mesmo CNPJ não fica em duas empresas ativas
create unique index if not exists empresas_cnpj_unico on public.empresas (cnpj) where deleted_at is null;

-- ---------- quem lê e quem grava ----------
-- o membro lê só o que a tela usa para entrar na empresa dele; o cadastro o administrador lê pela função abaixo.
-- O revoke da tabela tira também os grants por coluna; depois eles voltam, só os de leitura do membro.
revoke select on public.empresas from authenticated;
grant select (id, nome, created_at, updated_at, deleted_at) on public.empresas to authenticated;
-- gravar: as policies "empresas: administrador cria" e "empresas: administrador altera" deixam só o administrador
grant insert (razao_social, cnpj, telefone, email, endereco, complemento, bairro, cep, cidade, uf, responsavel, responsavel_telefone, responsavel_email, observacoes),
  update (razao_social, cnpj, telefone, email, endereco, complemento, bairro, cep, cidade, uf, responsavel, responsavel_telefone, responsavel_email, observacoes)
  on public.empresas to authenticated;

-- O cadastro das empresas ativas, em ordem de nome, só para o administrador; os outros recebem nada. Não passa pela
-- RLS nem pelos grants de coluna (security definer), por isso a conferência fica aqui dentro.
create or replace function public.empresas_cadastro() returns setof public.empresas
language sql stable security definer set search_path = '' as $fn$
  select * from public.empresas where deleted_at is null and (select crm.admin()) order by nome
$fn$;
revoke all on function public.empresas_cadastro() from public, anon;
grant execute on function public.empresas_cadastro() to authenticated;

-- ---------- empresa excluída fecha as telas ----------
-- membro ativo: o da equipe, e a empresa dele existe e não foi excluída (o administrador não depende de empresa)
create or replace function crm.membro_ativo() returns boolean
language sql stable security definer set search_path = '' as $fn$
  select exists (
    select 1 from public.membros m
    where m.user_id = (select auth.uid()) and m.ativo
      and (m.papel = 'admin' or exists (select 1 from public.empresas e where e.id = m.empresa_id and e.deleted_at is null))
  )
$fn$;

-- abre a tela: administrador abre todas; membro, as liberadas, e só enquanto a empresa dele existir
create or replace function crm.pode(variadic telas public.tela[]) returns boolean
language sql stable security definer set search_path = '' as $fn$
  select exists (
    select 1 from public.membros m
    where m.user_id = (select auth.uid()) and m.ativo
      and (m.papel = 'admin' or (
        exists (select 1 from public.empresas e where e.id = m.empresa_id and e.deleted_at is null)
        and exists (select 1 from public.membro_telas t where t.user_id = m.user_id and t.tela = any (telas))
      ))
  )
$fn$;
