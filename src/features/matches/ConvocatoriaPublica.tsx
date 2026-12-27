/**
 * Lo que abre una familia desde el grupo: quién va convocada y dos botones,
 * «Va» o «No va». Sin cuenta. Habla sólo con dos funciones de la base.
 */

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { PaginaPublica } from '@/components/PaginaPublica';
import { humanError, supabase } from '@/services/supabase';
import { cn, longDate } from '@/lib/utils';

interface Datos {
  abierta: boolean;
  club: string; escudo: string | null; equipo: string;
  rival: string; casa: boolean; fecha: string; hora: string; campo: string;
  citacion: string; lugar: string; equipacion: string; notas: string | null;
  jugadores: { id: string; nombre: string; respuesta: string }[];
}

export default function ConvocatoriaPublica() {
  const { token = '' } = useParams();
  const [datos, setDatos] = useState<Datos | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('convocatoria_publica', { p_token: token });
    if (e) { setError(humanError(e)); setDatos(null); return; }
    setDatos((data as Datos | null) ?? null);
  }, [token]);

  useEffect(() => { void cargar(); }, [cargar]);

  const responder = async (id: string, respuesta: 'confirmada' | 'rechazada') => {
    setEnviando(id + respuesta);
    setError(null);
    const { error: e } = await supabase.rpc('responder_convocatoria', {
      p_token: token, p_jugador: id, p_respuesta: respuesta,
    });
    /* Lo que se enseña es lo que dice el servidor, no lo que se ha tocado. */
    if (e) setError(humanError(e));
    await cargar();
    setEnviando(null);
  };

  if (datos === undefined) {
    return (
      <PaginaPublica>
        <p className="flex items-center justify-center gap-2 py-16 text-ink-500">
          <Loader2 size={18} className="animate-spin" /> Abriendo la convocatoria…
        </p>
      </PaginaPublica>
    );
  }

  if (!datos) {
    return (
      <PaginaPublica>
        <div className="rounded-3xl bg-panel p-6">
          <h1 className="font-titulo text-xl font-semibold text-ink-900">No hemos podido abrirla</h1>
          <p className="mt-2 text-base leading-relaxed text-ink-600">{error ?? 'Este enlace no existe.'}</p>
        </div>
      </PaginaPublica>
    );
  }

  return (
    <PaginaPublica club={datos.club} escudo={datos.escudo}>
      <p className="rotulo text-ink-500">Convocatoria · {datos.equipo}</p>
      <h1 className="mt-1 font-titulo text-2xl font-semibold leading-tight text-ink-900">
        {datos.casa ? 'En casa' : 'Fuera'} contra {datos.rival}
      </h1>

      <dl className="mt-4 divide-y divide-line rounded-3xl bg-panel px-5">
        {[
          ['Partido', `${longDate(datos.fecha)} · ${datos.hora}`],
          ['Campo', datos.campo],
          ['Citación', [datos.citacion, datos.lugar].filter(Boolean).join(' · ')],
          ['Equipación', datos.equipacion],
        ].filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex gap-4 py-3">
            <dt className="w-24 shrink-0 text-sm text-ink-500">{k}</dt>
            <dd className="min-w-0 flex-1 text-base text-ink-900">{v}</dd>
          </div>
        ))}
      </dl>
      {datos.notas && <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-ink-600">{datos.notas}</p>}

      {error && <p className="mt-4 rounded-2xl bg-bad/12 px-4 py-3 text-base text-bad">{error}</p>}
      {!datos.abierta && (
        <p className="mt-4 rounded-2xl bg-warn/12 px-4 py-3 text-base text-warn">
          Ya no se admiten respuestas. Si hay algún cambio, habla con el equipo.
        </p>
      )}

      <h2 className="mt-6 font-titulo text-base font-semibold text-ink-900">Busca a quien te toca y responde</h2>
      <ul className="mt-3 divide-y divide-line rounded-3xl bg-panel px-4">
        {datos.jugadores.map((j) => (
          <li key={j.id} className="flex items-center gap-2 py-3">
            <span className="min-w-0 flex-1 truncate text-base text-ink-900">{j.nombre}</span>
            {([['confirmada', 'Va', 'bg-ok/15 text-ok ring-ok'], ['rechazada', 'No va', 'bg-bad/15 text-bad ring-bad']] as const).map(([r, texto, color]) => (
              <button
                key={r} type="button" disabled={!datos.abierta || enviando !== null}
                onClick={() => void responder(j.id, r)}
                aria-pressed={j.respuesta === r}
                aria-label={`${j.nombre}: ${texto}`}
                className={cn(
                  'h-11 min-w-[4.25rem] shrink-0 rounded-full px-3 text-base font-medium disabled:opacity-60',
                  j.respuesta === r ? `${color} ring-2` : 'bg-raised text-ink-600',
                )}
              >
                {enviando === j.id + r ? <Loader2 size={16} className="mx-auto animate-spin" /> : texto}
              </button>
            ))}
          </li>
        ))}
      </ul>
    </PaginaPublica>
  );
}
