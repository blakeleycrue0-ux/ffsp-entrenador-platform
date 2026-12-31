/**
 * Las tres tarjetas de Inicio: lo siguiente, la asistencia y quién hay.
 *
 * Un número grande cada una y debajo su dibujo. Lo que no se sabe va con una
 * raya, nunca con un cero.
 */

import { Link } from 'react-router-dom';
import { ChevronRight, Clock, MapPin, Users } from 'lucide-react';
import { summarizeRecord } from '@/store/selectors';
import { cn, longDate, minutesToLabel, relativeDay } from '@/lib/utils';
import { CifraPuntos } from './CifraPuntos';
import type { DatosDeInicio } from './datos';

const FICHA = 'rounded-[26px] border border-line-sutil bg-panel p-5';
const SECUNDARIO =
  'flex h-11 flex-[2] items-center justify-center whitespace-nowrap rounded-xl border border-line bg-ink-900/[0.05]'
  + ' px-3 text-base font-medium text-ink-900 transition-colors active:bg-ink-900/[0.10]';
const PRINCIPAL =
  'metal-claro flex h-11 flex-[3] items-center justify-center whitespace-nowrap rounded-xl px-3 text-base font-semibold';

function Titulo({ titulo, debajo }: { titulo: string; debajo: string }) {
  return (
    <div className="min-w-0">
      <h2 className="font-display text-xl font-normal leading-tight text-ink-900">{titulo}</h2>
      <p className="mt-0.5 truncate text-sm text-ink-500">{debajo}</p>
    </div>
  );
}

export function Siguiente({ d }: { d: DatosDeInicio }) {
  const s = d.siguiente;
  if (!s) {
    return (
      <section data-vacio="fila" className={cn(FICHA, 'text-center')}>
        <h2 className="text-md font-semibold text-ink-900">No tienes nada programado</h2>
        <p className="mt-1.5 text-base text-ink-700">{longDate(new Date().toISOString().slice(0, 10))}</p>
        <Link to="/app/entrenamientos/nuevo" className={cn(PRINCIPAL, 'mx-auto mt-4 w-full max-w-[260px] flex-none')}>
          Crear entrenamiento
        </Link>
      </section>
    );
  }

  const sesion = s.tipo === 'sesion' ? s.dato : null;
  const partido = s.tipo === 'partido' ? s.dato : null;
  /* Lo otro que viene, en una línea. */
  const despues = sesion && d.partido
    ? { a: `/app/partidos/${d.partido.id}`, texto: `${d.partido.home ? 'vs' : 'en'} ${d.partido.opponent}`, dato: d.partido }
    : partido && d.sesion
      ? { a: `/app/entrenamientos/${d.sesion.id}`, texto: d.sesion.title, dato: d.sesion }
      : null;

  return (
    <section className={FICHA}>
      <div className="flex items-start justify-between gap-3">
        <Titulo
          titulo={sesion ? 'Próximo entrenamiento' : 'Próximo partido'}
          debajo={sesion ? sesion.title : `${partido!.home ? 'vs' : 'en'} ${partido!.opponent}`}
        />
        <span className="shrink-0 rounded-full bg-ink-900 px-3 py-1 text-sm font-medium text-ink-0">
          {relativeDay(s.dato.date)}
        </span>
      </div>

      <div className="mt-5 text-ink-900">
        <CifraPuntos valor={s.dato.start} alto={60} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-600">
        {sesion && (
          <span className="flex items-center gap-1.5">
            <Clock size={14} className="text-ink-500" />{minutesToLabel(sesion.duration)}
          </span>
        )}
        {s.dato.venue && (
          <span className="flex min-w-0 items-center gap-1.5">
            <MapPin size={14} className="shrink-0 text-ink-500" /><span className="truncate">{s.dato.venue}</span>
          </span>
        )}
        {sesion && (
          <span className="flex items-center gap-1.5">
            <Users size={14} className="text-ink-500" />{sesion.expectedPlayers} jugadores
          </span>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        {sesion ? (
          <>
            <Link to={`/app/entrenamientos/${sesion.id}`} className={PRINCIPAL}>Ver entrenamiento</Link>
            <Link to={`/app/entrenamientos/${sesion.id}/asistencia`} className={SECUNDARIO}>Pasar lista</Link>
          </>
        ) : (
          <Link to={`/app/partidos/${partido!.id}`} className={PRINCIPAL}>Ver partido y convocatoria</Link>
        )}
      </div>

      {despues && (
        <Link to={despues.a} className="-mx-5 -mb-5 mt-4 flex items-center gap-2.5 border-t border-line-sutil px-5 py-3">
          <span className="eyebrow shrink-0">Después</span>
          <span className="min-w-0 flex-1 truncate text-base text-ink-800">{despues.texto}</span>
          <span className="shrink-0 text-sm tabular-nums text-ink-500">
            {relativeDay(despues.dato.date)} · {despues.dato.start}
          </span>
          <ChevronRight size={15} className="shrink-0 text-ink-500" />
        </Link>
      )}
    </section>
  );
}

export function Asistencia({ d }: { d: DatosDeInicio }) {
  const media = d.resumen?.attendanceRate ?? null;
  const listas = d.data.attendance
    .filter((a) => a.teamId === d.equipo?.id)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((a) => summarizeRecord(a, d.plantilla.length).rate)
    .filter((r): r is number => r !== null)
    .slice(-12);

  return (
    <Link to="/app/analiticas" className={cn(FICHA, 'flex flex-col justify-between gap-4')}>
      <Titulo titulo="Asistencia" debajo={media === null ? 'sin listas todavía' : 'media en %'} />
      <span className="text-ink-900"><CifraPuntos valor={media === null ? '—' : String(media)} alto={46} /></span>
      {/* Una barra por lista, de la más antigua a la última. */}
      <span aria-hidden className="flex h-8 items-end gap-[3px]">
        {Array.from({ length: 12 }, (_, i) => listas[i - (12 - listas.length)]).map((r, i) => (
          <span
            key={i}
            className={cn('flex-1 rounded-[2px]', r === undefined ? 'bg-ink-900/[0.12]' : 'bg-ink-900')}
            style={{ height: r === undefined ? 3 : `${Math.max(10, r)}%` }}
          />
        ))}
      </span>
    </Link>
  );
}

export function Disponibles({ d }: { d: DatosDeInicio }) {
  const total = d.plantilla.length;
  const fuera = d.resumen?.unavailable ?? 0;

  return (
    <Link to="/app/disponibilidad" className={cn(FICHA, 'flex flex-col justify-between gap-4')}>
      <Titulo titulo="Disponibles" debajo={total === 0 ? 'sin plantilla' : `de ${total} en plantilla`} />
      <span className="text-ink-900"><CifraPuntos valor={total === 0 ? '—' : String(total - fuera)} alto={46} /></span>
      {/* Un punto por persona: hueco el que no está. */}
      <span aria-hidden className="flex min-h-8 flex-wrap content-end gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn('h-2 w-2 rounded-full', i < total - fuera ? 'bg-ink-900' : 'border border-ink-500')} />
        ))}
      </span>
    </Link>
  );
}
