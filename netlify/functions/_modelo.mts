/**
 * Con qué modelo contesta el asistente: Gemini si hay `GEMINI_API_KEY`, y si no
 * Anthropic. Las claves viven sólo en el servidor.
 */

export interface Turno { role: 'user' | 'assistant'; content: string }

export const hayModelo = () => Boolean(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY);

export class SinRespuesta extends Error {
  constructor(mensaje: string, readonly estado: number) { super(mensaje); }
}

export async function responde(sistema: string, turnos: Turno[]): Promise<string> {
  const gemini = process.env.GEMINI_API_KEY;
  const r = gemini
    ? await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL ?? 'gemini-flash-latest'}:generateContent`,
      {
        method: 'POST',
        /* En cabecera y no en la dirección, que acaba en los registros. */
        headers: { 'x-goog-api-key': gemini, 'content-type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: sistema }] },
          contents: turnos.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
          generationConfig: { maxOutputTokens: 4000 },
        }),
      },
    )
    : await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY!,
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

  if (!r.ok) {
    console.error('asistente: la API respondió', r.status, (await r.text().catch(() => '')).slice(0, 500));
    if (r.status === 401 || r.status === 403) throw new SinRespuesta('La clave del asistente no vale. Hay que revisarla en Netlify.', 503);
    if (r.status === 429) throw new SinRespuesta('Se ha gastado el cupo de preguntas por ahora. Prueba en un rato.', 429);
    throw new SinRespuesta('El asistente no ha podido contestar. Inténtalo otra vez.', 502);
  }

  const d = await r.json() as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    content?: { type: string; text?: string }[];
    stop_reason?: string;
  };
  if (d.stop_reason === 'refusal') throw new SinRespuesta('A eso no puedo contestar.', 422);
  const texto = (gemini
    ? (d.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '')
    : (d.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '')
  ).join('').trim();
  if (!texto) throw new SinRespuesta('El asistente ha contestado en blanco. Inténtalo otra vez.', 502);
  return texto;
}
