/**
 * El entrenador IA, en pantalla.
 * ---------------------------------------------------------------------------
 * Una conversación sobre ESTE equipo. Quien contesta es el servidor, que es
 * el único que conoce la clave y el único que decide qué datos del club mirar.
 *
 * DOS COSAS QUE SE DICEN SIN QUE NADIE PREGUNTE, porque callarlas sería
 * venderlo mejor de lo que es:
 *
 *  · QUÉ HA MIRADO. Debajo de cada respuesta va lo que tenía delante —tantas
 *    jugadores, tantas sesiones, tantos partidos—. Una respuesta sobre un
 *    equipo con cero listas pasadas vale menos que una sobre cuarenta, y
 *    quien lee tiene derecho a saber cuál de las dos está leyendo.
 *
 *  · QUÉ NO SABE. En la cabecera: nombres de pila y números, nada médico y
 *    nada de contacto. No es letra pequeña, es lo primero que se lee.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import { Button, EmptyState, Input, PageHeader, Select } from '@/components/ui';
import { Esfera, useAsistenteListo } from '@/components/layout/EsferaIA';
import { useClub } from '@/store/store';
import { visibleTeams } from '@/store/selectors';
import { pregunta, type Turno } from '@/services/entrenador';
import { useAnchura } from '@/components/layout/AppShell';

/* Para empezar. No son «funciones», son preguntas que de verdad se hacen y que
   se contestan con lo que el servidor manda: asistencia, calendario, sesión. */
const PARA_EMPEZAR = [
  '¿Quién está faltando más a los entrenamientos?',
  '¿Qué tengo esta semana?',
  'Móntame un calentamiento de 15 minutos',
  '¿Con cuántas jugadores cuento para el próximo partido?',
];

export default function EntrenadorPage() {
  useAnchura('tabla');
  const { data, teamId, setTeamId } = useClub();
  const equipos = visibleTeams(data);

  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [miro, setMiro] = useState<{ jugadores: number; sesiones: number; partidos: number } | null>(null);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const listo = useAsistenteListo();
  /* La última pregunta y su respuesta; lo anterior se sigue mandando al
     servidor, pero en pantalla no se apila. */
  const pregunta_ = [...turnos].reverse().find((t) => t.role === 'user')?.content;
  const respuesta = turnos.at(-1)?.role === 'assistant' ? turnos.at(-1)!.content : null;

  /* Cambiar de equipo empieza de cero: la conversación anterior hablaba de
     otra plantilla, y seguir tirando de ella daría respuestas sobre el equipo
     equivocado sin que se note. */
  useEffect(() => { setTurnos([]); setMiro(null); setFallo(null); }, [teamId]);

  const enviar = async (dicho: string) => {
    const limpio = dicho.trim();
    if (!limpio || pensando || !teamId) return;

    const conmigo: Turno[] = [...turnos, { role: 'user', content: limpio }];
    setTurnos(conmigo);
    setTexto('');
    setFallo(null);
    setPensando(true);
    try {
      const r = await pregunta(teamId, conmigo);
      setTurnos([...conmigo, { role: 'assistant', content: r.texto }]);
      setMiro(r.miro);
    } catch (e) {
      /* El turno de quien preguntó se queda puesto: borrarlo le haría
         escribirlo otra vez, y lo que falló no fue su pregunta. */
      setFallo(e instanceof Error ? e.message : 'No ha podido contestar.');
    } finally {
      setPensando(false);
    }
  };

  if (equipos.length === 0) {
    return (
      <>
        <PageHeader title="Entrenador" />
        <EmptyState
          title="Primero un equipo"
          description="El asistente habla de un equipo concreto: su plantilla, sus entrenamientos y sus partidos. Sin equipo no hay nada de lo que hablar."
          action={<Link to="/app/equipo-tecnico"><Button>Crear un equipo</Button></Link>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Asistente"
        actions={
          equipos.length > 1 ? (
            <Select value={teamId ?? ''} onChange={(e) => setTeamId(e.target.value)} aria-label="Equipo">
              {equipos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          ) : undefined
        }
      />

      <div className="mx-auto flex max-w-xl flex-col items-center text-center">
        <Esfera pensando={pensando} className="mt-4 h-36 w-36" />

        <div className="mt-6 min-h-[5rem] w-full" aria-live="polite">
          {pregunta_ && <p className="text-sm text-ink-500">{pregunta_}</p>}
          {pensando ? (
            <p className="mt-2 text-base text-ink-500" role="status">Mirando tu equipo…</p>
          ) : respuesta ? (
            <p className="mt-3 whitespace-pre-wrap text-left text-md leading-relaxed text-ink-900">{respuesta}</p>
          ) : !pregunta_ ? (
            <p className="text-xl font-semibold text-ink-900">¿Qué necesitas saber?</p>
          ) : null}
          {fallo && <p className="mt-3 text-base leading-relaxed text-ink-700" role="alert">{fallo}</p>}
          {miro && !pensando && respuesta && (
            <p className="mt-3 text-xs text-ink-500">
              Ha mirado {miro.jugadores} jugador{miro.jugadores === 1 ? '' : 's'},{' '}
              {miro.sesiones} entrenamiento{miro.sesiones === 1 ? '' : 's'} y{' '}
              {miro.partidos} partido{miro.partidos === 1 ? '' : 's'} de este equipo.
            </p>
          )}
        </div>

        {listo === false && (
          <p className="mt-2 w-full rounded-2xl bg-warn/12 px-4 py-3 text-left text-base leading-relaxed text-warn">
            Todavía no puede contestar: falta poner la clave <strong>ANTHROPIC_API_KEY</strong> en
            Netlify. En cuanto esté, funciona sin tocar nada más.
          </p>
        )}

        {turnos.length === 0 && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {PARA_EMPEZAR.map((p) => (
              <button
                key={p} onClick={() => void enviar(p)} disabled={listo !== true}
                className="rounded-full bg-panel px-4 py-2.5 text-sm text-ink-700 active:bg-raised disabled:opacity-60"
              >
                {p}
              </button>
            ))}
          </div>
        )}

        <form className="mt-5 flex w-full items-center gap-2" onSubmit={(e) => { e.preventDefault(); void enviar(texto); }}>
          <Input
            value={texto} onChange={(e) => setTexto(e.target.value)} disabled={listo !== true}
            placeholder="Pregunta sobre tu equipo…" aria-label="Tu pregunta"
            className="h-12 flex-1 rounded-full px-5"
          />
          <Button type="submit" aria-label="Enviar" loading={pensando} disabled={!texto.trim() || listo !== true} icon={<ArrowUp size={18} />} />
        </form>

        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          Ve nombres de pila, dorsales y asistencia. No ve teléfonos, tutores, fechas de nacimiento ni
          nada médico, y no da consejo médico.
        </p>
      </div>
    </>
  );
}
