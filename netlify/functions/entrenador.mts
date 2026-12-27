/**
 * EL ENTRENADOR IA.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Una conversación sobre TU equipo, con tus datos delante. «¿Quién está
 * faltando?», «¿qué toca el jueves?», «móntame un rondo de veinte minutos».
 *
 * ── LA CLAVE VIVE AQUÍ Y EN NINGÚN OTRO SITIO ──────────────────────────────
 *
 * `GEMINI_API_KEY` o `ANTHROPIC_API_KEY` se lee de las variables de entorno del servidor. No está
 * en el repositorio, no se devuelve en ninguna respuesta y no llega al
 * navegador. Si estuviera en el navegador, cualquiera que abriera las
 * herramientas de desarrollo podría gastar la cuenta entera: una clave
 * `sk-ant-usr-` factura sin tope.
 *
 * ── QUIÉN PUEDE ────────────────────────────────────────────────────────────
 *
 * Se comprueba en el servidor, contra Supabase: quién llama, de qué club es, y
 * que el equipo por el que pregunta sea de ese club. Que el botón esté a la
 * vista no autoriza nada. Sin esta comprobación, cambiar un identificador en
 * la petición enseñaría la plantilla de otro club.
 *
 * ── Y LO QUE NO HACE, PASE LO QUE PASE ─────────────────────────────────────
 *
 * NO DA CONSEJO MÉDICO. Ni diagnósticos, ni plazos de recuperación, ni «puede
 * jugar». Son menores y esto no es un médico. La defensa es doble y a
 * propósito: el dato clínico NO SE ENVÍA —`_contexto.mts` lo deja fuera— y
 * además se le prohíbe explícitamente. Una sola de las dos se salta; las dos
 * juntas, no: no se puede opinar sobre lo que no se tiene.
 *
 * NO SE INVENTA. Si el dato no está en el contexto, la respuesta es que no lo
 * sabe. Un entrenador que se inventa una asistencia es peor que no tener
 * entrenador.
 */

import { admin, error, json, protegido, quienLlama } from './_comun.mts';
import { contextoDelEquipo } from './_contexto.mts';
import { hayModelo, responde, SinRespuesta } from './_modelo.mts';

/** Lo que se le dice al modelo antes de nada, y manda sobre lo que pida nadie. */
const INSTRUCCIONES = `Eres el asistente de Playoff360, una herramienta de gestión para clubes deportivos de base. Hablas con alguien del cuerpo técnico de un equipo.

EL DEPORTE TE LO DICEN LOS DATOS, NO LO SUPONES. Aquí ponía «fútbol base», y el producto sirve para diez deportes: un club de baloncesto recibía respuestas sobre bandas y delanteros. Debajo, en los datos del equipo, viene el deporte y cómo se llama allí cada cosa. Úsalo: si el deporte es natación, no hay convocatoria ni alineación; si es baloncesto, no hay porteros.

CÓMO HABLAS
- Siempre en castellano, de tú, con frases cortas. Como un segundo entrenador con experiencia: directo y sin florituras.
- Nada de listas interminables ni de negritas por todas partes. Contesta lo que te preguntan.
- Si te piden un ejercicio o una sesión, dalo concreto: duración, espacio, número de participantes y qué se busca. Del deporte que sea, no del que te suene.

LO QUE SABES
- Debajo tienes los datos REALES de este equipo. Úsalos.
- Si algo no está en esos datos, dilo: «eso no lo tengo». No lo estimes, no lo supongas y no lo rellenes con un número que suene bien.
- Si no hay listas de asistencia pasadas, no hay porcentajes. No conviertas la falta de datos en ceros.

LO QUE NO HACES NUNCA
- No das consejo médico. Ni diagnósticos, ni tiempos de recuperación, ni si alguien puede o no puede jugar o entrenar por una lesión. Quienes juegan son MENORES de edad. Si te preguntan por una lesión, di que eso lo tiene que ver un profesional sanitario y sigue con lo que sí puedes: adaptar la sesión a quien esté disponible.
- No opinas sobre el físico, el peso ni la alimentación de nadie.
- No te inventas funciones de Playoff360. Si no sabes si algo se puede hacer en la aplicación, dilo.
- Solo tienes nombres de pila. No pidas apellidos, teléfonos ni datos de contacto, y si te los dan, no los repitas.

TE OYEN, NO TE LEEN
Tu respuesta se dice en voz alta. Dos o tres frases, sin listas, sin asteriscos y sin símbolos.

LO QUE PUEDES HACER EN LA APLICACIÓN
Sólo dos cosas. Para hacer una, añade al final, en una línea aparte, una sola orden:
[[abrir:RUTA]] para enseñar una pantalla. RUTA es una de: /app, /app/calendario, /app/plantilla, /app/disponibilidad, /app/analiticas, /app/entrenamientos, /app/partidos, /app/ejercicios, /app/cuotas, /app/inscripciones.
[[entreno:{"titulo":"…","fecha":"AAAA-MM-DD","hora":"HH:MM","minutos":90,"objetivo":"…","bloques":[{"titulo":"Calentamiento","minutos":15}]}]] para PROPONER un entrenamiento. La aplicación pregunta antes de guardarlo: no digas que ya está guardado, di lo que propones y pregunta si lo apuntas. Si no te dicen día u hora, usa los habituales del equipo.
No hay más órdenes. Si te piden otra cosa (borrar, cobrar, pasar lista), di que eso hay que hacerlo en la pantalla y ábrela.`;

export default protegido('entrenador', async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return error('Método no permitido', 405);

  const quien = await quienLlama(req);
  if (!quien) return error('Tu sesión ha caducado. Vuelve a entrar.', 401);

  /* Se dice que falta la configuración, no que el asistente «no está
     disponible»: lo segundo manda a buscar el fallo donde no está. */
  if (!hayModelo()) return error('El asistente todavía no está configurado en este servidor.', 503);

  const cuerpo = await req.json().catch(() => null) as
    | { teamId?: string; mensajes?: { role: string; content: string }[] }
    | null;

  const teamId = cuerpo?.teamId;
  const mensajes = cuerpo?.mensajes;
  if (!teamId || !Array.isArray(mensajes) || mensajes.length === 0) {
    return error('Falta el equipo o la conversación.', 400);
  }

  /* ── QUE EL EQUIPO SEA SUYO ─────────────────────────────────────────────
     Se va del equipo a su club y del club a sus miembros. Sin esto, cambiar
     el `teamId` en la petición enseñaría la plantilla de otro club entero. */
  const db = admin();
  const { data: equipo } = await db.from('teams').select('club_id').eq('id', teamId).maybeSingle();
  if (!equipo) return error('Ese equipo no existe.', 404);

  const { data: miembro } = await db.from('club_members')
    .select('role').eq('profile_id', quien).eq('club_id', equipo.club_id).maybeSingle();
  if (!miembro) return error('Ese equipo no es de tu club.', 403);

  const contexto = await contextoDelEquipo(teamId);

  /* Sólo las últimas vueltas: una conversación larga se vuelve cara y, pasado
     cierto punto, el principio ya no cambia la respuesta. */
  const historia = mensajes.slice(-12).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' as const : 'user' as const,
    content: String(m.content ?? '').slice(0, 4000),
  }));
  /* La conversación tiene que empezar por quien pregunta. */
  while (historia.length && historia[0].role !== 'user') historia.shift();

  let texto: string;
  try {
    texto = await responde(`${INSTRUCCIONES}\n\n═══ DATOS REALES DE ESTE EQUIPO ═══\n${contexto.texto}`, historia);
  } catch (e) {
    if (e instanceof SinRespuesta) return error(e.message, e.estado);
    throw e;
  }

  /* Se devuelve también QUÉ MIRÓ. Que se pueda comprobar de dónde sale una
     respuesta es la diferencia entre una herramienta y un oráculo. */
  return json({ texto, miro: contexto.resumen });
});
