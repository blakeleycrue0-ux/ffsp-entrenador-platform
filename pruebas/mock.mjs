export const REF = 'snywuosknlaewkynrtdc';
export const SUPA = `https://${REF}.supabase.co`;
export const CLUB = '11111111-1111-1111-1111-111111111111';
export const USER = '22222222-2222-2222-2222-222222222222';
export const USUARIO = { id: USER, email: 'e@e.test', app_metadata: {}, user_metadata: {}, aud: 'authenticated' };
export const j = (b = []) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

const NOMBRES = ['Ainhoa Ribas','Lucía Ferrer','Marta Colom','Nerea Vidal','Carla Pons','Julia Mestre',
  'Emma Riera','Alba Serra','Irene Bonet','Laia Munar','Noa Cerdà','Paula Amengual','Sara Tomàs',
  'Clara Adrover','Aina Sastre','Berta Llull'];
const POS = ['Portera','Central','Lateral derecha','Pivote','Delantera','Lateral izquierda','Interior',
  'Extremo derecha','Central','Mediapunta','Extremo izquierda','Interior','Portera','Central','Delantera','Pivote'];

export const PLAYERS = NOMBRES.map((name, i) => ({
  id: `p${i}`, team_id: 't1', name, number: i + 1, position: POS[i % POS.length],
  birth_date: `2010-0${(i % 9) + 1}-1${i % 9}`, short_name: null, secondary_position: null,
  availability_status: i === 3 ? 'lesionada' : i === 7 ? 'duda' : 'disponible',
  availability_note: null, availability_since: null, availability_until: null,
  foot: i % 3 === 0 ? 'Zurda' : 'Diestra', photo_url: null, guardians: [], archived_at: null,
  stats: { matches: 6, minutes: 380, goals: i % 5, assists: i % 3, yellow: 0, red: 0 },
  notes: '', joined_at: '2026-07-01', created_by: USER, phone: null, email: null,
}));

const bloques = n => Array.from({ length: n }, (_, i) => ({
  id: `b${i}`, title: ['Activación','Parte principal','Competición','Vuelta a la calma'][i] ?? `Bloque ${i+1}`,
  minutes: [15,35,25,10][i] ?? 15, drillId: null, notes: '' }));

export const TEAMS = [
  { id:'t1', club_id:CLUB, name:'Cadete A', category:'Cadete', season:'2026/27',
    competition:'Liga Autonómica', venue:'Campo Municipal', training_slots:[], created_by:USER },
  { id:'t2', club_id:CLUB, name:'Juvenil B', category:'Juvenil', season:'2026/27',
    competition:'Liga Nacional', venue:'Campo Municipal', training_slots:[], created_by:USER },
];
export const SESSIONS = [
  { id:'s1', team_id:'t1', date:d(1), start_time:'18:30', duration:90, title:'Presión tras pérdida',
    objective:'Reaccionar en los tres segundos siguientes a perder el balón', venue:'Campo Municipal',
    expected_players:16, blocks:bloques(4), status:'planificado', material:['Conos'], created_by:USER },
];
export const MATCHES = [
  { id:'m1', team_id:'t1', date:d(2), start_time:'11:00', opponent:'CE Andratx', home:true,
    status:'programado', venue:'Campo Municipal', competition:'Liga Autonómica', created_by:USER },
];
export const ATTENDANCE = [-2,-7,-9].map((n,k) => ({ id:`a${k}`, team_id:'t1', date:d(n), session_id:null,
  created_by:USER, marks:Object.fromEntries(PLAYERS.map((p,i)=>[p.id,{ mark:(i+k)%11===0?'ausente':(i+k)%7===0?'justificada':'presente', note:'' }])) }));
export const DRILLS = [
  { id:'d1', name:'Rondo 5v2 con apoyo', objective:'Circulación rápida', duration:12, tags:['posesión'],
    players_range:'7', material:['Conos'], description:'', created_by:USER },
];
export const PERFIL = { id:USER, full_name:'Marta Vives', role:'coordinadora', email:'e@e.test', licence:'UEFA B', phone:null };
export const CLUB_ROW = { role:'admin', clubs:{ id:CLUB, name:'Club Esportiu Exemple', short_name:'CE Exemple', city:'Palma', season:'2026/27', crest_url:null } };
/* Los planes tal y como están en la base después de la migración 0021: con
   precio puesto y SIN precio de Stripe, que es lo que hace que todavía no se
   pueda contratar nada. Los importes van en céntimos.

   PRO SON DOS EQUIPOS, no uno. Lo fue durante un tiempo, y era el motivo de
   que pagar por Pro no diera nada que no diera el plan gratuito: la migración
   0016 lo arregló en la base y esta copia va detrás, que para eso existe.

   EL ANUAL SON DIEZ MENSUALIDADES en los tres planes de pago. Y el Club ya
   tiene el suyo: lo tuvo vacío desde la 0019 hasta la 0021. El caso de «plan
   con mensual y sin anual» dejó de estar cubierto por casualidad aquí y pasó
   a tener su propio bloque en `precios.mjs`, que es donde debía estar. */
export const PLANES = [
  { tier:'free', name:'Gratis', max_teams:1, currency:'eur', trial_days:0, price_monthly:0, price_yearly:0, stripe_price_monthly:null, stripe_price_yearly:null },
  { tier:'pro', name:'Pro', max_teams:2, currency:'eur', trial_days:7, price_monthly:900, price_yearly:9000, stripe_price_monthly:null, stripe_price_yearly:null },
  { tier:'max', name:'Max', max_teams:5, currency:'eur', trial_days:7, price_monthly:2900, price_yearly:29000, stripe_price_monthly:null, stripe_price_yearly:null },
  { tier:'club', name:'Club', max_teams:12, currency:'eur', trial_days:7, price_monthly:5900, price_yearly:59000, stripe_price_monthly:null, stripe_price_yearly:null },
];

/* EL CATÁLOGO DE DEPORTES, con sólo lo que la interfaz lee. Es el fútbol de
   la tabla de verdad —comprobado contra ella—, porque las pantallas del
   simulacro son de un club de fútbol: si aquí hubiera otras posiciones, las
   etiquetas de color y los filtros de la plantilla saldrían vacíos y las
   pruebas de maquetación medirían una pantalla que nadie ve.

   `pruebas/deportes.mjs` es quien comprueba el catálogo ENTERO contra la
   base; esto es sólo lo que hace falta para pintar. */
export const DEPORTES = [
  { code:'futbol', name:'Fútbol', player_noun:'jugador', player_noun_pl:'jugadores',
    match_noun:'partido', match_noun_pl:'partidos',
    positions:['Portero','Central','Lateral derecho','Lateral izquierdo','Pivote','Interior','Mediapunta','Extremo derecho','Extremo izquierdo','Delantero'],
    lines:[
      { id:'porteria', label:'Portería', positions:['Portero'] },
      { id:'defensa', label:'Defensa', positions:['Central','Lateral derecho','Lateral izquierdo'] },
      { id:'medio', label:'Medio', positions:['Pivote','Interior','Mediapunta'] },
      { id:'ataque', label:'Ataque', positions:['Extremo derecho','Extremo izquierdo','Delantero'] },
    ],
    squad_size:18, on_field:11, match_minutes:90, orden:10 },
];

export async function mock(page, o = {}) {
  const {
    equipos = TEAMS, sub = null, planes = PLANES, club = CLUB_ROW, players = PLAYERS,
    /* Sesiones, partidos y listas también se pueden sustituir: hacen falta
       para comprobar que la guía de primeros pasos mira el DATO y no una
       marca guardada, sirviendo el club entero menos una cosa cada vez. */
    sessions = SESSIONS, matches = MATCHES, attendance = ATTENDANCE,
    /* ¿Tiene el servidor con qué cobrar? Es lo que contesta
       `/.netlify/functions/estado-pago`, y de ello depende `contratable`: con
       precio de Stripe y sin esto, no se puede contratar. Por defecto NO,
       que es la situación real mientras nadie ponga las variables de entorno
       en Netlify. */
    caja = false,
    /* La decisión sobre la medición de visitas. Por defecto «no» para que el
       aviso de cookies no salga en las demás pruebas y no tape nada; quien lo
       quiera probar pasa `null` y lo encuentra sin responder. */
    medicion = 'no',
    /* El catálogo de deportes. Se puede sustituir para comprobar que la
       plantilla de un club que no es de fútbol enseña SUS puestos. */
    deportesDelClub = DEPORTES,
    /* Cuotas y recibos. Vacíos por defecto, que es lo que tiene un club que
       todavía no ha creado ninguna: así las demás pruebas ven el estado
       vacío de verdad y no uno inventado. */
    cuotas = [],
    recibos = [],
    /* El asistente sale solo al entrar en Inicio y taparía lo que se prueba.
       `voz.mjs` pide que salga. */
    saluda = false,
  } = o;
  if (!saluda) await page.addInitScript(() => sessionStorage.setItem('p360.saludado', '1'));
  await page.route(`${SUPA}/**`, async route => {
    const u = new URL(route.request().url()); const p = u.pathname;
    if (p.startsWith('/auth/v1/user')) return route.fulfill(j(USUARIO));
    if (p.startsWith('/auth/v1/token')) return route.fulfill(j({ access_token:'x', token_type:'bearer', expires_in:3600, refresh_token:'x', user:USUARIO }));
    if (p === '/rest/v1/profiles') return route.fulfill(j(u.searchParams.has('id') ? PERFIL : [PERFIL]));
    if (p === '/rest/v1/club_members') return route.fulfill(j(club));
    if (p === '/rest/v1/teams') return route.fulfill(j(equipos));
    if (p === '/rest/v1/plans') return route.fulfill(j(planes));
    if (p === '/rest/v1/subscriptions') return route.fulfill(j(sub));
    if (p === '/rest/v1/players') return route.fulfill(j(players));
    if (p === '/rest/v1/sessions') return route.fulfill(j(sessions));
    if (p === '/rest/v1/matches') return route.fulfill(j(matches));
    if (p === '/rest/v1/attendance') return route.fulfill(j(attendance));
    if (p === '/rest/v1/drills') return route.fulfill(j(DRILLS));
    if (p === '/rest/v1/sports') return route.fulfill(j(deportesDelClub));
    if (p === '/rest/v1/fee_plans') return route.fulfill(j(cuotas));
    if (p === '/rest/v1/fee_charges') return route.fulfill(j(recibos));
    if (p === '/rest/v1/team_staff') return route.fulfill(j([{ team_id:'t1', profile_id:USER, role:'coordinadora' }]));
    return route.fulfill(j([]));
  });
  /* La función de Netlify no existe en `vite preview`: sin esta ruta devolvería
     el index.html, que no es JSON, y el cliente se quedaría —con razón— en
     «no hay caja». Se sirve a mano para que cada prueba elija el caso. */
  await page.route('**/.netlify/functions/estado-pago', r => r.fulfill(j({ listo: caja })));

  await page.addInitScript(([ref,u,med]) => {
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({
      access_token:'x', token_type:'bearer', refresh_token:'x', expires_in:3600,
      expires_at: Math.floor(Date.now()/1000)+3600, user:u }));
    if (med) localStorage.setItem('p360:medicion', med);
  }, [REF, USUARIO, medicion]);
}

/**
 * LAS FILAS TAL Y COMO LAS VA A RECIBIR POSTGREST, no tal y como las escribe
 * el cliente. Es una diferencia que costó un fallo en producción.
 *
 * Al escribir VARIAS filas de golpe, postgrest-js mira las claves de todas
 * —`Object.keys`— y manda la lista en `?columns=…`. Y una clave que existe con
 * valor `undefined` CUENTA: `JSON.stringify` la quita del cuerpo, pero su
 * nombre viaja igual en `columns`, y entonces PostgREST entiende que esa
 * columna venía vacía y le pone NULL. Con `id` eso es
 * «null value in column "id" violates not-null constraint», que es justo lo
 * que pasó al crear veintisiete entrenamientos de una vez.
 *
 * Un mock que sólo lea el cuerpo nunca ve eso. Éste aplica la misma regla, así
 * que una prueba que mire las filas ve lo que vería la base de datos.
 */
export function filasEnviadas(request) {
  const cuerpo = JSON.parse(request.postData() ?? '[]');
  const filas = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
  const columnas = new URL(request.url()).searchParams.get('columns');
  if (!columnas) return filas;
  const nombres = columnas.split(',').map((c) => c.replace(/^"|"$/g, ''));
  return filas.map((f) => Object.fromEntries(nombres.map((n) => [n, n in f ? f[n] : null])));
}
