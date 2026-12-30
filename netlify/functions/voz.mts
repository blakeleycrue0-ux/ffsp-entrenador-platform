/**
 * Convierte una frase del asistente en audio con ElevenLabs. Si no hay clave o
 * falla, el navegador la lee con la voz del móvil.
 */

import { admin, error, protegido, quienLlama } from './_comun.mts';

/** «George», voz de hombre de las que traen las cuentas; se cambia con `ELEVENLABS_VOICE_ID`. */
const VOZ = 'JBFqnCBsd6RMkjVDRZzb';

export default protegido('voz', async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return error('Método no permitido', 405);
  const quien = await quienLlama(req);
  if (!quien) return error('Tu sesión ha caducado. Vuelve a entrar.', 401);

  const clave = process.env.ELEVENLABS_API_KEY;
  if (!clave) return error('Sin voz configurada.', 503);

  /* Sólo para quien está en un club: cada frase gasta cupo de la cuenta. */
  const { data: miembro } = await admin().from('club_members').select('club_id').eq('profile_id', quien).limit(1);
  if (!miembro?.length) return error('Sin club.', 403);

  const cuerpo = await req.json().catch(() => null) as { texto?: string } | null;
  const texto = String(cuerpo?.texto ?? '').trim().slice(0, 600);
  if (!texto) return error('No hay nada que decir.', 400);

  const r = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${process.env.ELEVENLABS_VOICE_ID ?? VOZ}?output_format=mp3_44100_64`,
    {
      method: 'POST',
      headers: { 'xi-api-key': clave, 'content-type': 'application/json' },
      body: JSON.stringify({ text: texto, model_id: 'eleven_flash_v2_5', language_code: 'es' }),
    },
  );
  if (!r.ok) {
    console.error('voz: ElevenLabs respondió', r.status, (await r.text().catch(() => '')).slice(0, 300));
    return error('No ha salido la voz.', 502);
  }
  return new Response(r.body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
});
