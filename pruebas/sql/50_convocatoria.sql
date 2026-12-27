-- El enlace de la convocatoria (0029): qué enseña, quién puede responder y quién no.
\set ON_ERROR_STOP on
set client_min_messages to notice;

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111','a@prueba.test');
insert into clubs (id, name, created_by) values
  ('33333333-3333-3333-3333-333333333333','CE Prueba','11111111-1111-1111-1111-111111111111');
insert into teams (id, name, club_id, created_by) values
  ('44444444-4444-4444-4444-444444444444','Alevin','33333333-3333-3333-3333-333333333333',
   '11111111-1111-1111-1111-111111111111');
insert into players (id, team_id, name, phone, notes) values
  ('55555555-5555-5555-5555-555555555555','44444444-4444-4444-4444-444444444444','Marta Colom Riera','600000000','nota privada'),
  ('66666666-6666-6666-6666-666666666666','44444444-4444-4444-4444-444444444444','Julia Mestre','600000001','');
insert into matches (id, team_id, opponent, date) values
  ('77777777-7777-7777-7777-777777777777','44444444-4444-4444-4444-444444444444','Andratx', current_date + 3);
insert into callups (match_id, team_id, entries, share_token) values
  ('77777777-7777-7777-7777-777777777777','44444444-4444-4444-4444-444444444444',
   '[{"playerId":"55555555-5555-5555-5555-555555555555","selected":true,"response":"pendiente"},
     {"playerId":"66666666-6666-6666-6666-666666666666","selected":false,"response":"pendiente"}]',
   'token-de-prueba');

begin;
set local role anon;
do $$
declare j jsonb;
begin
  j := convocatoria_publica('token-de-prueba');
  if j->'jugadores' = '[{"id":"55555555-5555-5555-5555-555555555555","nombre":"Marta C.","respuesta":"pendiente"}]'::jsonb
     and j::text not like '%600000000%' and j::text not like '%privada%'
  then raise notice '    ✓ enseña sólo a las convocadas, con nombre e inicial';
  else raise notice '    ✗ enseña de más: %', j; end if;

  perform responder_convocatoria('token-de-prueba','55555555-5555-5555-5555-555555555555','confirmada');
  if convocatoria_publica('token-de-prueba')->'jugadores'->0->>'respuesta' = 'confirmada'
  then raise notice '    ✓ la respuesta queda guardada';
  else raise notice '    ✗ no se guarda'; end if;

  begin
    perform responder_convocatoria('token-de-prueba','66666666-6666-6666-6666-666666666666','confirmada');
    raise notice '    ✗ responde por quien no está convocada';
  exception when raise_exception then raise notice '    ✓ no responde por quien no está convocada'; end;

  begin
    perform responder_convocatoria('otro-token','55555555-5555-5555-5555-555555555555','confirmada');
    raise notice '    ✗ vale un token inventado';
  exception when raise_exception then raise notice '    ✓ un token inventado no vale'; end;

  if (select count(*) from callups) = 0 and (select count(*) from callup_replies) = 0
  then raise notice '    ✓ un anónimo no lee las tablas';
  else raise notice '    ✗ un anónimo lee las tablas'; end if;
end $$;
commit;

update matches set date = current_date - 1;
begin;
set local role anon;
do $$
begin
  perform responder_convocatoria('token-de-prueba','55555555-5555-5555-5555-555555555555','rechazada');
  raise notice '    ✗ se puede responder a un partido pasado';
exception when raise_exception then raise notice '    ✓ pasado el partido no admite respuestas';
end $$;
commit;
