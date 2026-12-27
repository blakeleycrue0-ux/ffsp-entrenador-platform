-- Quien administra un club abre sus documentos, y sólo los suyos (0028).
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin-a@prueba.test'),
  ('22222222-2222-2222-2222-222222222222', 'admin-b@prueba.test'),
  ('33333333-3333-3333-3333-333333333333', 'entrena@prueba.test');
insert into clubs (id, name, created_by) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Club A', '11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Club B', '22222222-2222-2222-2222-222222222222');
insert into club_members (club_id, profile_id, role) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'admin'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'admin'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'entrenadora');
insert into storage.objects (bucket_id, name) values
  ('inscripciones', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/i1/dni.jpg'),
  ('inscripciones', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/i2/dni.jpg'),
  ('inscripciones', 'esto-no-es-un-uuid/suelto.jpg');

create or replace function mira(quien text, rol text, deben int) returns text
language plpgsql as $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', quien, true);
  execute format('set local role %I', rol);
  select count(*) into n from storage.objects where bucket_id = 'inscripciones';
  reset role;
  return case when n = deben then '    ✓ ve ' else '    ✗ debía ver ' || deben || ' y ve ' end || n;
end $$;

\echo '  el administrador del club A (1), la entrenadora (0) y un anónimo (0)'
select mira('11111111-1111-1111-1111-111111111111', 'authenticated', 1);
select mira('22222222-2222-2222-2222-222222222222', 'authenticated', 1);
select mira('33333333-3333-3333-3333-333333333333', 'authenticated', 0);
select mira('', 'anon', 0);
drop function mira(text, text, int);
