/**
 * Lo que el asistente puede pedir que haga la aplicación. Viene escrito en su
 * respuesta como `[[abrir:…]]` o `[[entreno:{…}]]` y se valida aquí: lo que no
 * cuadre se ignora. Nada se guarda sin que la persona diga que sí.
 */

const RUTAS = ['/app', '/app/calendario', '/app/plantilla', '/app/disponibilidad', '/app/analiticas',
  '/app/entrenamientos', '/app/partidos', '/app/ejercicios', '/app/cuotas', '/app/inscripciones'];

export interface Propuesta {
  titulo: string; fecha: string; hora: string; minutos: number; objetivo: string;
  bloques: { titulo: string; minutos: number }[];
}

export type Orden = { tipo: 'abrir'; ruta: string } | { tipo: 'entreno'; entreno: Propuesta } | null;

const minutos = (v: unknown, si: number) => {
  const n = Math.round(Number(v));
  return n > 0 && n <= 300 ? n : si;
};

export function leerOrden(respuesta: string): { texto: string; orden: Orden } {
  const m = respuesta.match(/\[\[(abrir|entreno):([\s\S]*)\]\]/);
  const texto = respuesta.replace(/\[\[[\s\S]*\]\]/, '').replace(/[*#`_]/g, '').trim();
  if (!m) return { texto, orden: null };
  if (m[1] === 'abrir') {
    const ruta = m[2].trim();
    return { texto, orden: RUTAS.includes(ruta) ? { tipo: 'abrir', ruta } : null };
  }
  try {
    const e = JSON.parse(m[2]) as Record<string, unknown>;
    const fecha = String(e.fecha ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) return { texto, orden: null };
    const hora = /^\d{1,2}:\d{2}$/.test(String(e.hora)) ? String(e.hora).padStart(5, '0') : '18:00';
    const bloques = (Array.isArray(e.bloques) ? e.bloques : []).slice(0, 8).map((b: Record<string, unknown>) => ({
      titulo: String(b?.titulo ?? '').slice(0, 80) || 'Bloque', minutos: minutos(b?.minutos, 15),
    }));
    return {
      texto,
      orden: {
        tipo: 'entreno',
        entreno: {
          titulo: String(e.titulo ?? '').slice(0, 80) || 'Entrenamiento',
          fecha, hora, minutos: minutos(e.minutos, 90),
          objetivo: String(e.objetivo ?? '').slice(0, 300), bloques,
        },
      },
    };
  } catch {
    return { texto, orden: null };
  }
}
