/**
 * Hablar y escuchar en el navegador.
 *
 * Para hablar se pide el audio al servidor (ElevenLabs) y, si no puede, lee el
 * propio móvil. Para escuchar se usa el reconocimiento de voz del navegador,
 * que no está en todos: donde no esté, se escribe.
 */

import { supabase } from './supabase';

let altavoz: HTMLAudioElement | null = null;
const SILENCIO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

/**
 * Se llama DENTRO del toque, antes de cualquier espera: el iPhone sólo deja
 * sonar un audio que se haya arrancado con el dedo.
 */
export function prepararAudio() {
  altavoz ??= new Audio();
  altavoz.src = SILENCIO;
  void altavoz.play().catch(() => {});
  window.speechSynthesis?.speak(new SpeechSynthesisUtterance(''));
}

export function callar() {
  altavoz?.pause();
  window.speechSynthesis?.cancel();
}

/** El último audio, para que repetir una frase no gaste cupo otra vez. */
let ultimo: { texto: string; url: string } | null = null;

async function audioDe(texto: string): Promise<string> {
  if (ultimo?.texto === texto) return ultimo.url;
  const { data } = await supabase.auth.getSession();
  const r = await fetch('/.netlify/functions/voz', {
    method: 'POST',
    headers: { authorization: `Bearer ${data.session?.access_token ?? ''}`, 'content-type': 'application/json' },
    body: JSON.stringify({ texto }),
  });
  if (!r.ok || !r.headers.get('content-type')?.includes('audio')) throw new Error('sin voz');
  if (ultimo) URL.revokeObjectURL(ultimo.url);
  ultimo = { texto, url: URL.createObjectURL(await r.blob()) };
  return ultimo.url;
}

/* Voces de hombre en español que traen Mac, iPhone, Windows y Android. */
const DE_HOMBRE = /jorge|diego|juan|carlos|enrique|pablo|álvaro|alvaro|eddy|reed|rocko|male|hombre/i;

function conElMovil(texto: string): Promise<boolean> {
  return new Promise((fin) => {
    if (!window.speechSynthesis) return fin(true);
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'es-ES';
    const espanolas = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('es'));
    const hombre = espanolas.find((v) => DE_HOMBRE.test(v.name));
    if (hombre) u.voice = hombre;
    else u.pitch = 0.8;
    /* Sin un toque previo, algunos navegadores ni suenan ni avisan. */
    const reloj = setTimeout(() => fin(false), 2000);
    u.onstart = () => clearTimeout(reloj);
    u.onend = () => { clearTimeout(reloj); fin(true); };
    u.onerror = (e) => { clearTimeout(reloj); fin(e.error !== 'not-allowed'); };
    window.speechSynthesis.speak(u);
  });
}

/** Dice una frase. Devuelve `false` si el navegador no ha dejado que suene. */
export async function decir(texto: string): Promise<boolean> {
  callar();
  try {
    const url = await audioDe(texto);
    altavoz ??= new Audio();
    altavoz.src = url;
    await new Promise<void>((fin, falla) => {
      altavoz!.onended = () => fin();
      altavoz!.onpause = () => fin();
      altavoz!.play().catch(falla);
    });
    return true;
  } catch (e) {
    if ((e as Error).name === 'NotAllowedError') return false;
    return conElMovil(texto);
  }
}

/** ¿Ya dio permiso al micrófono? Donde no se puede preguntar, se supone que no. */
export async function microfonoPermitido(): Promise<boolean> {
  try {
    const p = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    return p.state === 'granted';
  } catch {
    return false;
  }
}

/* El reconocimiento no está en los tipos de TypeScript. */
interface Reconocedor {
  lang: string; interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
const Clase = () => {
  const w = window as unknown as Record<string, new () => Reconocedor>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const puedeEscuchar = () => Boolean(Clase());

export function escuchar(alOir: (frase: string) => void, alAcabar: (fallo?: string) => void): () => void {
  const r = new (Clase())();
  r.lang = 'es-ES';
  r.interimResults = false;
  let fallo: string | undefined;
  r.onresult = (e) => alOir(e.results[0][0].transcript);
  r.onerror = (e) => {
    fallo = e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? 'El móvil no me deja usar el micrófono. Actívalo en los ajustes del navegador, o escribe.'
      : e.error === 'no-speech' ? 'No te he oído. Toca y vuelve a hablar.' : undefined;
  };
  r.onend = () => alAcabar(fallo);
  r.start();
  return () => r.stop();
}
