-- Marcar un recibo con las mismas columnas que manda `cuotas.marcar()`.
-- Nace de un fallo real: sin `paid_cents` la restricción de la 0025 rechazaba
-- la fila y el botón «Marcar» no funcionaba, con la prueba de interfaz en verde.
\set ON_ERROR_STOP on
set client_min_messages to notice;

insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111','admin@prueba.test');
insert into clubs (id, name, created_by) values
  ('33333333-3333-3333-3333-333333333333','CE Prueba','11111111-1111-1111-1111-111111111111');
insert into teams (id, name, club_id, created_by) values
  ('44444444-4444-4444-4444-444444444444','Alevin','33333333-3333-3333-3333-333333333333',
   '11111111-1111-1111-1111-111111111111');
insert into players (id, team_id, name) values
  ('55555555-5555-5555-5555-555555555555','44444444-4444-4444-4444-444444444444','Sammy');
insert into fee_charges (id, club_id, player_id, concept, amount_cents, period_label)
values ('66666666-6666-6666-6666-666666666666','33333333-3333-3333-3333-333333333333',
  '55555555-5555-5555-5555-555555555555','Temporada', 20000, '2026-11');

do $$
declare r uuid := '66666666-6666-6666-6666-666666666666';
begin
  update fee_charges set status='pagado', paid_cents=20000, paid_at=now(), method='efectivo' where id=r;
  raise notice '    ✓ marcar pagado funciona';
  update fee_charges set status='pendiente', paid_cents=10000, paid_at=null, method=null where id=r;
  raise notice '    ✓ cobrar a medias funciona';
  update fee_charges set status='exento', paid_cents=0 where id=r;
  raise notice '    ✓ exento funciona';
  begin
    update fee_charges set status='pendiente', paid_cents=30000 where id=r;
    raise notice '    ✗ deja cobrar más que el importe';
  exception when check_violation then raise notice '    ✓ no deja cobrar más que el importe';
  end;
end $$;
