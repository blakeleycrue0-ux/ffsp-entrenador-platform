-- ════════════════════════════════════════════════════════════════════════════
-- LAS FAMILIAS RESPONDEN A LA CONVOCATORIA DESDE UN ENLACE
-- ════════════════════════════════════════════════════════════════════════════
--
-- Las respuestas van en SU PROPIA TABLA y no dentro de `callups.entries`. La
-- aplicación guarda `entries` entera desde lo que tiene cargado: una respuesta
-- metida ahí se borraría en cuanto el cuerpo técnico tocara la convocatoria con
-- la pantalla abierta desde antes.
--
-- El enlace se reparte en el grupo del equipo, así que quien lo tenga puede
-- contestar por cualquiera de la lista. Es asumido: no hay cuentas de familia,
-- y el cuerpo técnico ve y corrige cada respuesta. A cambio el enlace enseña lo
-- mínimo (nombre e inicial) y deja de admitir respuestas al pasar el partido.

alter table public.callups
  add column if not exists share_token text not null default encode(gen_random_bytes(16), 'hex');
create unique index if not exists callups_share_token_idx on public.callups (share_token);

create table if not exists public.callup_replies (
  callup_id    uuid not null references public.callups(id) on delete cascade,
  player_id    uuid not null references public.players(id) on delete cascade,
  response     text not null check (response in ('confirmada', 'rechazada')),
  responded_at timestamptz not null default now(),
  primary key (callup_id, player_id)
);
alter table public.callup_replies enable row level security;

/* Lee el cuerpo técnico del equipo. Escribir, nadie: sólo la función. */
drop policy if exists callup_replies_lee on public.callup_replies;
create policy callup_replies_lee on public.callup_replies for select to authenticated
  using (exists (select 1 from public.callups c where c.id = callup_id and has_team_access(c.team_id)));

create or replace function public.convocatoria_publica(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  c record;
  m record;
  t record;
begin
  select * into c from callups where share_token = p_token;
  if not found then return null; end if;
  select * into m from matches where id = c.match_id;
  select te.name as equipo, cl.name as club, cl.crest_url as escudo into t
    from teams te join clubs cl on cl.id = te.club_id where te.id = c.team_id;

  return jsonb_build_object(
    'abierta', m.status = 'programado' and m.date >= (now() at time zone 'Europe/Madrid')::date,
    'club', t.club, 'escudo', t.escudo, 'equipo', t.equipo,
    'rival', m.opponent, 'casa', m.home, 'fecha', m.date, 'hora', m.start_time, 'campo', m.venue,
    'citacion', c.meeting_time, 'lugar', c.meeting_place, 'equipacion', c.kit, 'notas', c.notes,
    'jugadores', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id,
          /* Nombre e inicial: lo justo para que cada familia se encuentre. */
          'nombre', split_part(trim(p.name), ' ', 1)
                    || coalesce(' ' || nullif(left(split_part(trim(p.name), ' ', 2), 1), '') || '.', ''),
          'respuesta', case
            when r.response is not null
              and r.responded_at >= coalesce(nullif(e->>'respondedAt', '')::timestamptz, '-infinity')
            then r.response else e->>'response' end
        ) order by p.name)
      from jsonb_array_elements(c.entries) e
      join players p on p.id::text = e->>'playerId' and p.team_id = c.team_id
      left join callup_replies r on r.callup_id = c.id and r.player_id = p.id
      where (e->>'selected')::boolean
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.responder_convocatoria(p_token text, p_jugador uuid, p_respuesta text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  c record;
begin
  select ca.id, ca.entries into c
    from callups ca join matches m on m.id = ca.match_id
   where ca.share_token = p_token
     and m.status = 'programado'
     and m.date >= (now() at time zone 'Europe/Madrid')::date;
  if not found then
    raise exception 'Esta convocatoria ya no admite respuestas.' using errcode = 'P0001';
  end if;
  if p_respuesta not in ('confirmada', 'rechazada') then
    raise exception 'Respuesta no válida.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(c.entries) e
    where e->>'playerId' = p_jugador::text and (e->>'selected')::boolean
  ) then
    raise exception 'No está en la convocatoria.' using errcode = 'P0001';
  end if;

  insert into callup_replies (callup_id, player_id, response)
  values (c.id, p_jugador, p_respuesta)
  on conflict (callup_id, player_id)
  do update set response = excluded.response, responded_at = now();
end;
$$;

revoke all on function public.convocatoria_publica(text) from public;
revoke all on function public.responder_convocatoria(text, uuid, text) from public;
grant execute on function public.convocatoria_publica(text) to anon, authenticated;
grant execute on function public.responder_convocatoria(text, uuid, text) to anon, authenticated;
