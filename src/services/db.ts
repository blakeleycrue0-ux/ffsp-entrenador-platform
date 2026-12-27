/**
 * Capa de acceso a datos.
 * ---------------------------------------------------------------------------
 * Único punto de la aplicación que habla con la base de datos. Traduce entre
 * el modelo de dominio (camelCase, tipos de `@/types`) y el esquema de
 * PostgreSQL (snake_case). Ningún componente importa `supabase` directamente.
 *
 * La seguridad NO se implementa aquí: la aplican las políticas RLS del
 * servidor. Estas consultas simplemente piden todo lo que el usuario puede
 * ver; la base de datos decide qué devuelve.
 */

import { supabase } from './supabase';
import { billing, conLaCajaAbierta, parsePlan } from './billing';
import type {
  ActivityItem, AttendanceMark, AttendanceRecord, Callup, CallupEntry, Club, ClubData, CoachTask, Drill, Match,
  MessageThread, Notification, Player, Staff, Team, TeamStaffLink, TrainingSession,
} from '@/types';
import { EMPTY_CLUB_DATA } from '@/types';
import { mandaLaGuia } from './correo';

/* ─────────────────────────────── Traductores ──────────────────────────────── */

type Row = Record<string, unknown>;

const toStaff = (r: Row, teamIds: string[] = []): Staff => ({
  id: r.id as string,
  name: (r.full_name as string) || (r.email as string) || 'Sin nombre',
  email: (r.email as string) ?? '',
  phone: (r.phone as string) ?? undefined,
  licence: (r.licence as string) ?? undefined,
  role: r.role as Staff['role'],
  avatar: (r.avatar_url as string) ?? undefined,
  teamIds,
  createdAt: r.created_at as string,
  setupHiddenAt: (r.setup_hidden_at as string | null) ?? null,
  quiereNovedades: (r.marketing_consent as boolean | null) ?? false,
});

/**
 * EL IDENTIFICADOR SÓLO VIAJA SI EXISTE, y la clave no se queda puesta vacía.
 * ---------------------------------------------------------------------------
 * `{ id: undefined }` NO es lo mismo que no poner `id`, y la diferencia tumbó
 * una escritura en producción.
 *
 * Al escribir VARIAS filas de golpe, postgrest-js recoge las claves de todas
 * —`Object.keys`, que SÍ incluye las que valen `undefined`— y manda la lista
 * en `?columns=…`. El cuerpo va sin `id`, porque `JSON.stringify` quita lo
 * indefinido; pero su nombre viaja igual en `columns`, y entonces PostgREST
 * entiende que esa columna venía vacía y escribe NULL. Resultado al crear
 * veintisiete entrenamientos de una vez:
 *
 *   null value in column "id" of relation "sessions" violates not-null constraint
 *
 * Con una sola fila no se nota —ahí no hay `columns` y lo que no está en el
 * cuerpo lo rellena la base con su valor por defecto—, así que el fallo sólo
 * salía en bloque. Esto quita la clave entera, que es lo que había que hacer
 * desde el principio en los dos casos.
 */
const conId = (id: string | undefined): { id?: string } => (id ? { id } : {});

const toTeam = (r: Row): Team => ({
  id: r.id as string,
  clubId: (r.club_id as string) ?? undefined,
  name: r.name as string,
  category: (r.category as string) ?? '',
  season: (r.season as string) ?? '',
  competition: (r.competition as string) ?? '',
  venue: (r.venue as string) ?? '',
  trainingSlots: (r.training_slots as Team['trainingSlots']) ?? [],
  createdBy: (r.created_by as string) ?? undefined,
});

const fromTeam = (t: Team, userId?: string) => ({
  ...conId(t.id),
  // Sin club, el servidor rechaza la fila. Se envía siempre.
  club_id: t.clubId,
  name: t.name,
  category: t.category,
  season: t.season,
  competition: t.competition,
  venue: t.venue,
  training_slots: t.trainingSlots,
  created_by: t.createdBy ?? userId ?? null,
});

const toPlayer = (r: Row): Player => ({
  id: r.id as string,
  teamId: r.team_id as string,
  name: r.name as string,
  shortName: (r.short_name as string) || (r.name as string),
  number: (r.number as number) ?? 0,
  position: (r.position as Player['position']) ?? '',
  secondaryPosition: (r.secondary_position as Player['secondaryPosition']) ?? undefined,
  foot: (r.foot as Player['foot']) ?? 'Diestra',
  birthDate: (r.birth_date as string) ?? undefined,
  phone: (r.phone as string) ?? undefined,
  email: (r.email as string) ?? undefined,
  photo: (r.photo_url as string) ?? undefined,
  guardians: (r.guardians as Player['guardians']) ?? [],
  availability: {
    status: r.availability_status as Player['availability']['status'],
    note: (r.availability_note as string) ?? undefined,
    since: (r.availability_since as string) ?? undefined,
    until: (r.availability_until as string) ?? undefined,
  },
  stats: (r.stats as Player['stats']) ?? { matches: 0, minutes: 0, goals: 0, assists: 0, yellow: 0, red: 0 },
  notes: (r.notes as string) ?? undefined,
  joinedAt: (r.joined_at as string) ?? '',
  archivedAt: (r.archived_at as string) ?? undefined,
});

const fromPlayer = (p: Player) => ({
  ...conId(p.id),
  team_id: p.teamId,
  name: p.name,
  short_name: p.shortName,
  number: p.number,
  position: p.position,
  secondary_position: p.secondaryPosition ?? null,
  foot: p.foot,
  birth_date: p.birthDate || null,
  phone: p.phone || null,
  email: p.email || null,
  photo_url: p.photo || null,
  guardians: p.guardians,
  availability_status: p.availability.status,
  availability_note: p.availability.note || null,
  availability_since: p.availability.since || null,
  availability_until: p.availability.until || null,
  stats: p.stats,
  notes: p.notes || null,
  joined_at: p.joinedAt || new Date().toISOString().slice(0, 10),
  archived_at: p.archivedAt || null,
});

const toDrill = (r: Row, favorites: Set<string>): Drill => ({
  id: r.id as string,
  name: r.name as string,
  objective: (r.objective as string) ?? '',
  tags: (r.tags as Drill['tags']) ?? [],
  ageRange: (r.age_range as string) ?? '',
  players: (r.players_range as string) ?? '',
  duration: (r.duration as number) ?? 15,
  material: (r.material as string[]) ?? [],
  description: (r.description as string) ?? '',
  progressions: (r.progressions as string[]) ?? [],
  tactic: (r.tactic as Drill['tactic']) ?? [],
  animation: r.animation ?? undefined,
  favorite: favorites.has(r.id as string),
  createdBy: (r.created_by as string) ?? undefined,
});

const fromDrill = (d: Drill, userId?: string) => ({
  ...conId(d.id),
  name: d.name,
  objective: d.objective,
  tags: d.tags,
  age_range: d.ageRange,
  players_range: d.players,
  duration: d.duration,
  material: d.material,
  description: d.description,
  progressions: d.progressions,
  tactic: d.tactic,
  animation: d.animation ?? null,
  created_by: d.createdBy ?? userId ?? null,
});

/**
 * Los bloques vienen de una columna `jsonb`, y ahí puede haber CUALQUIER COSA:
 * una sesión guardada por una versión anterior, un bloque al que le falta la
 * lista de etiquetas, un `duration` que llegó como texto. La aplicación leía
 * `b.tags.includes(...)` directamente y un solo bloque sin etiquetas tiraba la
 * pantalla entera de entrenamientos —comprobado: «Cannot read properties of
 * undefined»—.
 *
 * Se normaliza AQUÍ, en el único sitio por donde pasan todas las sesiones, en
 * vez de poner un `?.` en cada pantalla que las lee: así el resto del código
 * puede fiarse del tipo, que es justo lo que se le prometió.
 */
const toBloques = (valor: unknown): TrainingSession['blocks'] => {
  if (!Array.isArray(valor)) return [];
  return valor
    .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
    .map((b, i) => ({
      id: typeof b.id === 'string' ? b.id : `b${i}`,
      drillId: typeof b.drillId === 'string' ? b.drillId : undefined,
      title: typeof b.title === 'string' ? b.title : 'Bloque',
      duration: typeof b.duration === 'number' && b.duration >= 0 ? b.duration : 0,
      tags: Array.isArray(b.tags) ? b.tags.filter((t): t is string => typeof t === 'string') : [],
      notes: typeof b.notes === 'string' ? b.notes : undefined,
      series: typeof b.series === 'string' ? b.series : undefined,
    })) as TrainingSession['blocks'];
};

const toSession = (r: Row): TrainingSession => ({
  id: r.id as string,
  teamId: r.team_id as string,
  title: r.title as string,
  date: r.date as string,
  start: (r.start_time as string) ?? '19:00',
  duration: (r.duration as number) ?? 0,
  venue: (r.venue as string) ?? '',
  objective: (r.objective as string) ?? '',
  expectedPlayers: (r.expected_players as number) ?? 0,
  material: (r.material as string[]) ?? [],
  notes: (r.notes as string) ?? undefined,
  blocks: toBloques(r.blocks),
  status: r.status as TrainingSession['status'],
  generatedByAI: (r.generated_by_ai as boolean) ?? false,
});

const fromSession = (s: TrainingSession, userId?: string) => ({
  ...conId(s.id),
  team_id: s.teamId,
  title: s.title,
  date: s.date,
  start_time: s.start,
  duration: s.duration,
  venue: s.venue,
  objective: s.objective,
  expected_players: s.expectedPlayers,
  material: s.material,
  notes: s.notes || null,
  blocks: s.blocks,
  status: s.status,
  generated_by_ai: s.generatedByAI ?? false,
  created_by: userId ?? null,
});

const toMatch = (r: Row): Match => ({
  id: r.id as string,
  teamId: r.team_id as string,
  opponent: r.opponent as string,
  competition: (r.competition as string) ?? '',
  date: r.date as string,
  start: (r.start_time as string) ?? '',
  venue: (r.venue as string) ?? '',
  home: (r.home as boolean) ?? true,
  matchday: (r.matchday as number) ?? undefined,
  status: r.status as Match['status'],
  result:
    r.result_own !== null && r.result_own !== undefined
      ? { own: r.result_own as number, rival: (r.result_rival as number) ?? 0 }
      : undefined,
  formation: (r.formation as string) ?? undefined,
  notes: (r.notes as string) ?? undefined,
});

const fromMatch = (m: Match, userId?: string) => ({
  ...conId(m.id),
  team_id: m.teamId,
  opponent: m.opponent,
  competition: m.competition,
  date: m.date,
  start_time: m.start,
  venue: m.venue,
  home: m.home,
  matchday: m.matchday ?? null,
  status: m.status,
  result_own: m.result?.own ?? null,
  result_rival: m.result?.rival ?? null,
  formation: m.formation || null,
  notes: m.notes || null,
  created_by: userId ?? null,
});

const toCallup = (r: Row): Callup => ({
  id: r.id as string,
  matchId: r.match_id as string,
  teamId: r.team_id as string,
  slots: (r.slots as number) ?? 16,
  meetingTime: (r.meeting_time as string) ?? '',
  meetingPlace: (r.meeting_place as string) ?? '',
  kit: (r.kit as string) ?? '',
  notes: (r.notes as string) ?? undefined,
  entries: (r.entries as Callup['entries']) ?? [],
  sentAt: (r.sent_at as string) ?? undefined,
  status: r.status as Callup['status'],
  shareToken: (r.share_token as string) ?? undefined,
});

/** Lo que han contestado las familias manda si es más reciente que lo apuntado. */
const conRespuestas = (c: Callup, filas: Row[]): Callup => ({
  ...c,
  entries: c.entries.map((e) => {
    const r = filas.find((f) => f.callup_id === c.id && f.player_id === e.playerId);
    if (!r) return e;
    const cuando = r.responded_at as string;
    if (e.respondedAt && Date.parse(e.respondedAt) > Date.parse(cuando)) return e;
    return { ...e, response: r.response as CallupEntry['response'], respondedAt: cuando };
  }),
});

const fromCallup = (c: Callup) => ({
  ...conId(c.id),
  match_id: c.matchId,
  team_id: c.teamId,
  slots: c.slots,
  meeting_time: c.meetingTime,
  meeting_place: c.meetingPlace,
  kit: c.kit,
  notes: c.notes || null,
  entries: c.entries,
  status: c.status,
  sent_at: c.sentAt || null,
});

/**
 * Las marcas guardadas antes de ampliar los estados usaban «pendiente» para
 * decir «nadie ha pasado lista». Se traduce al leer, sin tocar lo guardado:
 * los registros antiguos siguen siendo válidos y significan lo mismo.
 */
const MARCAS_ANTIGUAS: Record<string, AttendanceMark> = {
  pendiente: 'sin_registrar',
};

const MARCAS_VALIDAS: AttendanceMark[] = [
  'presente', 'tarde', 'justificada', 'lesionada', 'ausente', 'sin_registrar',
];

const toMarks = (raw: unknown): AttendanceRecord['marks'] => {
  const entries = Object.entries((raw as AttendanceRecord['marks']) ?? {});
  const out: AttendanceRecord['marks'] = {};
  for (const [playerId, value] of entries) {
    const mark = value?.mark as string;
    out[playerId] = {
      ...value,
      mark: MARCAS_ANTIGUAS[mark] ?? (MARCAS_VALIDAS.includes(mark as AttendanceMark)
        ? (mark as AttendanceMark)
        : 'sin_registrar'),
    };
  }
  return out;
};

const toAttendance = (r: Row): AttendanceRecord => ({
  id: r.id as string,
  sessionId: r.session_id as string,
  teamId: r.team_id as string,
  date: r.date as string,
  marks: toMarks(r.marks),
  savedAt: (r.saved_at as string) ?? undefined,
});

const fromAttendance = (a: AttendanceRecord, userId?: string) => ({
  ...conId(a.id),
  session_id: a.sessionId,
  team_id: a.teamId,
  date: a.date,
  marks: a.marks,
  saved_at: a.savedAt ?? new Date().toISOString(),
  created_by: userId ?? null,
});

const toMessage = (r: Row): MessageThread => ({
  id: r.id as string,
  channel: (r.channel as MessageThread['channel']) ?? 'whatsapp',
  kind: r.kind as MessageThread['kind'],
  scope: (r.scope as MessageThread['scope']) ?? 'equipo',
  teamId: r.team_id as string,
  playerId: (r.player_id as string) ?? undefined,
  subject: (r.subject as string) ?? '',
  body: (r.body as string) ?? '',
  status: r.status as MessageThread['status'],
  createdAt: r.created_at as string,
  scheduledFor: (r.scheduled_for as string) ?? undefined,
  sentAt: (r.sent_at as string) ?? undefined,
  recipients: (r.recipients as number) ?? 0,
  responses: (r.responses as MessageThread['responses']) ?? undefined,
  simulated: (r.simulated as boolean) ?? true,
});

const fromMessage = (m: MessageThread, userId?: string) => ({
  ...conId(m.id),
  team_id: m.teamId,
  player_id: m.playerId ?? null,
  channel: m.channel,
  kind: m.kind,
  scope: m.scope,
  subject: m.subject,
  body: m.body,
  status: m.status,
  scheduled_for: m.scheduledFor ?? null,
  sent_at: m.sentAt ?? null,
  recipients: m.recipients,
  responses: m.responses ?? null,
  simulated: m.simulated,
  created_by: userId ?? null,
});

const toTask = (r: Row): CoachTask => ({
  id: r.id as string,
  title: r.title as string,
  detail: (r.detail as string) ?? undefined,
  done: (r.done as boolean) ?? false,
  dueDate: (r.due_date as string) ?? undefined,
  priority: (r.priority as CoachTask['priority']) ?? 'media',
  teamId: (r.team_id as string) ?? undefined,
  link: (r.link as string) ?? undefined,
});

const fromTask = (t: CoachTask, userId: string) => ({
  ...conId(t.id),
  profile_id: userId,
  team_id: t.teamId ?? null,
  title: t.title,
  detail: t.detail ?? null,
  done: t.done,
  due_date: t.dueDate || null,
  priority: t.priority,
  link: t.link ?? null,
});

const toNotification = (r: Row): Notification => ({
  id: r.id as string,
  icon: (r.icon as Notification['icon']) ?? 'alerta',
  title: r.title as string,
  detail: (r.detail as string) ?? undefined,
  link: (r.link as string) ?? undefined,
  read: (r.read as boolean) ?? false,
  createdAt: r.created_at as string,
});

const toActivity = (r: Row): ActivityItem => ({
  id: r.id as string,
  text: r.text as string,
  at: r.created_at as string,
  teamId: (r.team_id as string) ?? undefined,
  kind: (r.kind as ActivityItem['kind']) ?? 'sesion',
  link: (r.link as string) ?? undefined,
});

/* ──────────────────────────── Carga del espacio ───────────────────────────── */

const unwrap = <T,>(res: { data: T | null; error: unknown }): T => {
  if (res.error) throw res.error;
  return (res.data ?? []) as T;
};

/**
 * Carga todo lo que la usuaria puede ver. RLS se encarga del filtrado: si no
 * tiene equipos asignados, las consultas devuelven listas vacías.
 */
export async function loadWorkspace(userId: string): Promise<ClubData> {
  /**
   * PRIMERO, ASEGURAR QUE EXISTE EL PERFIL.
   *
   * El perfil lo crea un disparador al darse de alta, y si ese disparador no
   * llegó a hacerlo —o la fila se perdió después— la cuenta quedaba viva pero
   * inservible: `updateProfile` actualizaba cero filas sin decir nada y crear
   * un club fallaba con un error de clave foránea en bruto, porque
   * `clubs.created_by` apunta a `profiles`. Y no había manera de arreglarlo
   * desde el cliente: `profiles` no tiene política de INSERT, a propósito.
   *
   * Esta llamada es del servidor, sólo puede crear el perfil de QUIEN LLAMA y
   * no hace nada si ya existe. Si falla, no se corta la carga: lo más probable
   * es que el perfil esté y no pase nada, y dejar a alguien sin entrar por
   * esto sería peor que el problema.
   */
  await supabase.rpc('asegurar_perfil').then(
    () => undefined,
    () => undefined,
  );

  /* ── LA GUÍA, AL ENTRAR ──────────────────────────────────────────────────
     Aquí y no en la pantalla de alta, porque aquí es donde se sabe que el
     perfil existe: la función del servidor lee el nombre y la dirección de
     `profiles`, y si se llamara antes no habría de dónde leerlos.

     SE INTENTA AL ENTRAR Y NO SÓLO AL CREAR LA CUENTA. Antes iba colgado de
     que `asegurar_perfil` devolviera `true`, que pasa una sola vez en la
     vida: quien ya tenía cuenta cuando se montó el correo —y quien se diera
     de alta mientras el envío estuviera caído— se quedaba esperando a la
     ronda del día siguiente. Al entrar es cuando la persona está delante de
     la pantalla, que es cuando sirve de algo.

     QUE SE INTENTE A CADA RATO NO MANDA NADA A CADA RATO. Quien decide es
     `emails_enviados` en el servidor, con su clave primaria: el segundo
     intento choca y se va sin mandar. Esto no puede duplicar un correo
     aunque se llame mil veces.

     Y si falla —sin red, sin clave de Brevo— no se corta nada: la ronda
     diaria repasa de todas formas quién se quedó sin guía, que es quien
     nunca llega a entrar. */
  void mandaLaGuia();

  const [profileRes, staffRes, teamsRes, teamStaffRes, clubRes, tasksRes, notifsRes, plansRes] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('profiles').select('*'),
      supabase.from('teams').select('*').order('name'),
      supabase.from('team_staff').select('*'),
      // El club de quien entra. RLS ya limita la consulta a los suyos.
      supabase
        .from('club_members')
        .select('role, clubs(id, name, short_name, city, season, crest_url, sport)')
        .eq('profile_id', userId)
        .order('created_at')
        .limit(1)
        .maybeSingle(),
      supabase.from('tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(40),
      // Los planes son públicos; la suscripción se pide aparte, cuando ya se
      // sabe de qué club hablamos.
      supabase.from('plans').select('*').order('tier'),
    ]);

  if (profileRes.error) throw profileRes.error;
  if (teamsRes.error) throw teamsRes.error;

  const clubRow = clubRes.data as Row | null;
  const clubData = (clubRow?.clubs ?? null) as Row | null;
  const club: Club | null = clubData
    ? {
        id: clubData.id as string,
        name: clubData.name as string,
        shortName: (clubData.short_name as string) || (clubData.name as string),
        city: (clubData.city as string) ?? undefined,
        season: (clubData.season as string) ?? undefined,
        crestUrl: (clubData.crest_url as string) ?? undefined,
        sport: (clubData.sport as string) ?? undefined,
        role: (clubRow?.role as Club['role']) ?? undefined,
      }
    : null;

  /* La suscripción se pide ahora, ya sabiendo el club. Si falla no se tumba la
     carga entera: sin ella la aplicación se comporta como plan gratuito, que
     es lo que el servidor va a aplicar de todas formas. */
  /* Los planes, con `contratable` pasado por la realidad del servidor: tener
     precio en Stripe no es tener con qué cobrar, y de `contratable` cuelga que
     `entitlements` cierre funciones o no. Si la comprobación no contesta se da
     por cerrada la caja, que es el lado que no rompe nada. */
  const plans = conLaCajaAbierta(
    ((plansRes.data ?? []) as Row[]).map(parsePlan),
    await billing.pasarelaAbierta().catch(() => false),
  );
  const subscription = club ? await billing.suscripcion(club.id).catch(() => null) : null;

  const teamStaffRows = (teamStaffRes.data ?? []) as Row[];
  const teamStaff: TeamStaffLink[] = teamStaffRows.map((r) => ({
    teamId: r.team_id as string,
    profileId: r.profile_id as string,
    role: r.role as Staff['role'],
  }));

  const teamsFor = (id: string) => teamStaff.filter((l) => l.profileId === id).map((l) => l.teamId);

  const profile = profileRes.data ? toStaff(profileRes.data as Row, teamsFor(userId)) : null;
  const staff = ((staffRes.data ?? []) as Row[]).map((r) => toStaff(r, teamsFor(r.id as string)));
  const teams = ((teamsRes.data ?? []) as Row[]).map(toTeam);
  const teamIds = teams.map((t) => t.id);

  // Sin equipos visibles no hace falta pedir nada más.
  if (teamIds.length === 0) {
    const [drillsRes, favRes] = await Promise.all([
      supabase.from('drills').select('*').order('name'),
      supabase.from('drill_favorites').select('drill_id').eq('profile_id', userId),
    ]);
    const favorites = new Set(((favRes.data ?? []) as Row[]).map((r) => r.drill_id as string));
    return {
      ...EMPTY_CLUB_DATA,
      profile,
      club,
      /* Un club sin ningún equipo todavía es justo el caso del plan gratuito:
         aquí es donde más falta hace saber cuántos equipos permite. */
      plans,
      subscription,
      staff,
      teams,
      teamStaff,
      drills: ((drillsRes.data ?? []) as Row[]).map((r) => toDrill(r, favorites)),
      tasks: ((tasksRes.data ?? []) as Row[]).map(toTask),
      notifications: ((notifsRes.data ?? []) as Row[]).map(toNotification),
    };
  }

  const [playersRes, sessionsRes, matchesRes, callupsRes, attendanceRes, messagesRes, activityRes, drillsRes, favRes] =
    await Promise.all([
      supabase.from('players').select('*').in('team_id', teamIds).order('number'),
      supabase.from('sessions').select('*').in('team_id', teamIds).order('date', { ascending: false }),
      supabase.from('matches').select('*').in('team_id', teamIds).order('date', { ascending: false }),
      supabase.from('callups').select('*').in('team_id', teamIds),
      supabase.from('attendance').select('*').in('team_id', teamIds).order('date', { ascending: false }),
      supabase.from('messages').select('*').in('team_id', teamIds).order('created_at', { ascending: false }).limit(100),
      supabase.from('activity').select('*').in('team_id', teamIds).order('created_at', { ascending: false }).limit(40),
      supabase.from('drills').select('*').order('name'),
      supabase.from('drill_favorites').select('drill_id').eq('profile_id', userId),
    ]);

  /* Aparte y sin exigirla: si la tabla aún no existe, las convocatorias cargan
     igual. RLS deja ver sólo las de los equipos propios. */
  const { data: replies } = await supabase.from('callup_replies').select('*');

  const favorites = new Set(((favRes.data ?? []) as Row[]).map((r) => r.drill_id as string));

  return {
    ...EMPTY_CLUB_DATA,
    profile,
    club,
    plans,
    subscription,
    staff,
    teams,
    teamStaff,
    players: unwrap<Row[]>(playersRes).map(toPlayer),
    sessions: unwrap<Row[]>(sessionsRes).map(toSession),
    matches: unwrap<Row[]>(matchesRes).map(toMatch),
    callups: unwrap<Row[]>(callupsRes).map((r) => conRespuestas(toCallup(r), (replies ?? []) as Row[])),
    attendance: unwrap<Row[]>(attendanceRes).map(toAttendance),
    messages: unwrap<Row[]>(messagesRes).map(toMessage),
    activity: unwrap<Row[]>(activityRes).map(toActivity),
    drills: unwrap<Row[]>(drillsRes).map((r) => toDrill(r, favorites)),
    tasks: ((tasksRes.data ?? []) as Row[]).map(toTask),
    notifications: ((notifsRes.data ?? []) as Row[]).map(toNotification),
  };
}

/* ─────────────────────────────── Escrituras ───────────────────────────────── */

const one = async <T,>(promise: PromiseLike<{ data: unknown; error: unknown }>, map: (r: Row) => T): Promise<T> => {
  const { data, error } = await promise;
  if (error) throw error;
  return map(data as Row);
};

/** Como `one`, pero cuando la escritura devuelve varias filas de golpe. */
const varias = async <T,>(promise: PromiseLike<{ data: unknown; error: unknown }>, map: (r: Row) => T): Promise<T[]> => {
  const { data, error } = await promise;
  if (error) throw error;
  return ((data ?? []) as Row[]).map(map);
};

export const db = {
  /* Equipos y cuerpo técnico — sólo coordinación (lo impone RLS) */

  /**
   * Crear y editar son dos operaciones distintas, y aquí hay que separarlas.
   *
   * Con `upsert`, PostgREST manda `insert … on conflict do update`, y eso
   * obliga a PostgreSQL a validar TAMBIÉN la política de UPDATE de la tabla.
   * La de `teams` es `using (can_manage_team(id))`: pregunta si administras el
   * club de ESE equipo, mirando la fila por su `id`. Al crear, esa fila todavía
   * no existe, así que la respuesta es que no, y el equipo se rechazaba
   * siempre con «new row violates row-level security policy» — un mensaje que
   * suena a falta de permisos cuando en realidad sobraba una operación.
   *
   * Las demás tablas se libran porque sus políticas de UPDATE miran columnas
   * que sí viajan en la fila (`team_id`, `created_by`), no su propio `id`.
   */
  saveTeam: (t: Team, userId: string) => {
    const row = fromTeam(t, userId);
    if (t.id) {
      return one(
        supabase.from('teams').update(row).eq('id', t.id).select().single(),
        toTeam,
      );
    }
    const { id: _sinId, ...nuevo } = row;
    return one(supabase.from('teams').insert(nuevo).select().single(), toTeam);
  },

  deleteTeam: async (id: string) => {
    const { error } = await supabase.from('teams').delete().eq('id', id);
    if (error) throw error;
  },

  assignStaff: async (teamId: string, profileId: string, role: Staff['role']) => {
    const { error } = await supabase
      .from('team_staff')
      .upsert({ team_id: teamId, profile_id: profileId, role }, { onConflict: 'team_id,profile_id' });
    if (error) throw error;
  },

  unassignStaff: async (teamId: string, profileId: string) => {
    const { error } = await supabase.from('team_staff').delete().eq('team_id', teamId).eq('profile_id', profileId);
    if (error) throw error;
  },

  updateProfile: async (id: string, patch: { full_name?: string; phone?: string; licence?: string; role?: Staff['role'] }) => {
    const { error } = await supabase.from('profiles').update(patch).eq('id', id);
    if (error) throw error;
  },

  /**
   * Apagar o volver a encender la guía de primeros pasos.
   *
   * Va aparte de `updateProfile` a propósito: aquello acepta nombre, teléfono
   * y CARGO, y el cargo lo puede cambiar la administración del club. Esto es
   * una preferencia de quien lo pulsa y de nadie más, así que tiene su propia
   * puerta y escribe una sola columna.
   */
  setupGuia: async (id: string, visible: boolean) => {
    const { error } = await supabase
      .from('profiles')
      .update({ setup_hidden_at: visible ? null : new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  },

  /* Jugadores */
  savePlayer: (p: Player) => one(supabase.from('players').upsert(fromPlayer(p)).select().single(), toPlayer),

  deletePlayer: async (id: string) => {
    const { error } = await supabase.from('players').delete().eq('id', id);
    if (error) throw error;
  },

  /* Ejercicios */
  saveDrill: (d: Drill, userId: string) =>
    one(supabase.from('drills').upsert(fromDrill(d, userId)).select().single(), (r) => toDrill(r, new Set())),

  deleteDrill: async (id: string) => {
    const { error } = await supabase.from('drills').delete().eq('id', id);
    if (error) throw error;
  },

  setFavorite: async (drillId: string, userId: string, favorite: boolean) => {
    const { error } = favorite
      ? await supabase.from('drill_favorites').upsert({ drill_id: drillId, profile_id: userId })
      : await supabase.from('drill_favorites').delete().eq('drill_id', drillId).eq('profile_id', userId);
    if (error) throw error;
  },

  /* Entrenamientos */
  saveSession: (s: TrainingSession, userId: string) =>
    one(supabase.from('sessions').upsert(fromSession(s, userId)).select().single(), toSession),

  /**
   * Varios entrenamientos en una sola escritura.
   *
   * No es un lujo de rendimiento: importar la temporada son treinta sesiones,
   * y treinta peticiones de una en una fallan a medias —quince creadas,
   * quince no— sin que nadie sepa dónde se quedó. En una sola, la política de
   * acceso decide una vez y el resultado es «todas» o «ninguna».
   */
  saveSessions: async (lista: TrainingSession[], userId: string) => {
    /* NUEVAS Y EXISTENTES VAN POR SEPARADO, aunque hoy nadie mezcle las dos.
       En una escritura en bloque, PostgREST recibe UNA lista de columnas para
       todas las filas: si en la misma tanda va una sesión con identificador y
       otra sin él, la columna `id` entra en esa lista y a la nueva se le
       escribe NULL. Separarlas hace que cada tanda tenga sus propias columnas
       y que eso no pueda pasar nunca; cada una sigue siendo una sola petición,
       que es lo que evita que se queden quince creadas y quince no. */
    const nuevas = lista.filter((s) => !s.id);
    const existentes = lista.filter((s) => s.id);
    const salida: TrainingSession[] = [];
    if (nuevas.length > 0) {
      salida.push(...await varias(
        supabase.from('sessions').insert(nuevas.map((s) => fromSession(s, userId))).select(),
        toSession,
      ));
    }
    if (existentes.length > 0) {
      salida.push(...await varias(
        supabase.from('sessions').upsert(existentes.map((s) => fromSession(s, userId))).select(),
        toSession,
      ));
    }
    return salida;
  },

  deleteSession: async (id: string) => {
    const { error } = await supabase.from('sessions').delete().eq('id', id);
    if (error) throw error;
  },

  /* Partidos y convocatorias */
  saveMatch: (m: Match, userId: string) =>
    one(supabase.from('matches').upsert(fromMatch(m, userId)).select().single(), toMatch),

  deleteMatch: async (id: string) => {
    const { error } = await supabase.from('matches').delete().eq('id', id);
    if (error) throw error;
  },

  saveCallup: (c: Callup) =>
    one(supabase.from('callups').upsert(fromCallup(c), { onConflict: 'match_id' }).select().single(), toCallup),

  /* Asistencia */
  saveAttendance: (a: AttendanceRecord, userId: string) =>
    one(
      supabase.from('attendance').upsert(fromAttendance(a, userId), { onConflict: 'session_id' }).select().single(),
      toAttendance,
    ),

  /* Mensajes */
  saveMessage: (m: MessageThread, userId: string) =>
    one(supabase.from('messages').upsert(fromMessage(m, userId)).select().single(), toMessage),

  deleteMessage: async (id: string) => {
    const { error } = await supabase.from('messages').delete().eq('id', id);
    if (error) throw error;
  },

  /* Tareas */
  saveTask: (t: CoachTask, userId: string) =>
    one(supabase.from('tasks').upsert(fromTask(t, userId)).select().single(), toTask),

  deleteTask: async (id: string) => {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) throw error;
  },

  /* Avisos */
  markNotificationRead: async (id: string) => {
    const { error } = await supabase.from('notifications').update({ read: true }).eq('id', id);
    if (error) throw error;
  },

  markAllNotificationsRead: async (userId: string) => {
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('profile_id', userId)
      .eq('read', false);
    if (error) throw error;
  },

  /* Actividad — registro de lo que va ocurriendo en el equipo */
  logActivity: (item: Omit<ActivityItem, 'id' | 'at'>, userId: string) =>
    one(
      supabase
        .from('activity')
        .insert({
          team_id: item.teamId ?? null,
          profile_id: userId,
          kind: item.kind,
          text: item.text,
          link: item.link ?? null,
        })
        .select()
        .single(),
      toActivity,
    ),
};
