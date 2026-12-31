/**
 * Con qué modelo contesta el asistente. Las claves viven sólo en el servidor.
 *
 * Primero Anthropic y después Gemini, y si una clave no sirve se prueba la
 * otra. Pasó de verdad: había una `GEMINI_API_KEY` que Google rechazaba, iba
 * primero, y el asistente no contestaba teniendo al lado una clave buena.
 */

export interface Turno { role: 'user' | 'assistant'; content: string }

export const hayModelo = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);

export class SinRespuesta extends Error {
  constructor(mensaje: string, readonly estado: number) { super(mensaje); }
}

const conAnthropic = (clave: string, sistema: string, turnos: Turno[]) =>
  fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': clave,
      'anthropic-version': '2026-10-21',
      /* Si el modelo declina una petición, la contesta otro en la misma llamada. */
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-opus-5-5',
      max_tokens: 8000,
      /* Se está hablando con alguien: pesa más contestar pronto. */
      output_config: { effort: 'low' },
      fallbacks: 'default',
      system: sistema,
      messages: turnos,
    }),
  });

const conGemini = (clave: string, sistema: string, turnos: Turno[]) =>
  fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL ?? 'gemini-flash-latest'}:generateContent`,
    {
      method: 'POST',
      /* En cabecera y no en la dirección, que acaba en los registros. */
      headers: { 'x-goog-api-key': clave, 'content-type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: sistema }] },
        contents: turnos.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
        generationConfig: { maxOutputTokens: 4000 },
      }),
    },
  );

/** Lo que se le dice a quien pregunta según lo que haya contestado la API. */
function motivo(estado: number, cuerpo: string): SinRespuesta {
  if (/credit balance|billing/i.test(cuerpo)) {
    return new SinRespuesta('La cuenta del asistente no tiene saldo. Hay que añadirlo en la web de Anthropic.', 503);
  }
  if (/workspace/i.test(cuerpo)) {
    return new SinRespuesta('La clave del asistente no está asignada a un espacio de trabajo. Hay que crear otra en Anthropic.', 503);
  }
  if (estado === 401 || estado === 403 || /api[_ ]key/i.test(cuerpo)) {
    return new SinRespuesta('La clave del asistente no vale. Hay que revisarla en Netlify.', 503);
  }
  if (estado === 429) return new SinRespuesta('Se ha gastado el cupo de preguntas por ahora. Prueba en un rato.', 429);
  return new SinRespuesta(`El asistente no ha podido contestar (error ${estado}). Inténtalo otra vez.`, 502);
}

async function textoDe(r: Response): Promise<string> {
  const d = await r.json() as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    content?: { type: string; text?: string }[];
    stop_reason?: string;
  };
  if (d.stop_reason === 'refusal') throw new SinRespuesta('A eso no puedo contestar.', 422);
  const texto = (d.candidates
    ? (d.candidates[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '')
    : (d.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '')
  ).join('').trim();
  if (!texto) throw new SinRespuesta('El asistente ha contestado en blanco. Inténtalo otra vez.', 502);
  return texto;
}

export async function responde(sistema: string, turnos: Turno[]): Promise<string> {
  const proveedores = [
    ['anthropic', process.env.ANTHROPIC_API_KEY, conAnthropic],
    ['gemini', process.env.GEMINI_API_KEY, conGemini],
  ] as const;

  let primero: SinRespuesta | null = null;
  for (const [nombre, clave, llamar] of proveedores) {
    if (!clave) continue;
    const r = await llamar(clave, sistema, turnos);
    if (r.ok) return textoDe(r);
    const cuerpo = await r.text().catch(() => '');
    console.error(`asistente (${nombre}): la API respondió`, r.status, cuerpo.slice(0, 500));
    /* Se cuenta el fallo del primero, que es el que se espera que funcione. */
    primero ??= motivo(r.status, cuerpo);
  }
  throw primero ?? new SinRespuesta('El asistente todavía no está configurado en este servidor.', 503);
}
