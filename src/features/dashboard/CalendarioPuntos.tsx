/**
 * El día en grande y el mes en puntos.
 *
 * Cada punto es un día y lo que pasa en él: hecho, sin lista, por venir o
 * partido. Sale de los entrenamientos, las listas y los partidos guardados;
 * un día sin nada es un punto apagado, no un fallo.
 */

import { Link } from 'react-router-dom';
import { cn, toISODate, today } from '@/lib/utils';
import type { ClubData } from '@/types';

const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const fecha = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('es-ES', o);

export function CalendarioPuntos({ data, teamIds }: { data: ClubData; teamIds: string[] }) {
  const hoy = today();
  const hoyISO = toISODate(hoy);
  const dias = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  /* La semana empieza en lunes. */
  const hueco = (new Date(hoy.getFullYear(), hoy.getMonth(), 1).getDay() + 6) % 7;

  const mios = <T extends { teamId: string }>(lista: T[]) => lista.filter((x) => teamIds.includes(x.teamId));
  const sesiones = mios(data.sessions);
  const partidos = mios(data.matches);
  const conLista = new Set(mios(data.attendance).map((a) => a.date));

  return (
    <section aria-label="Calendario del mes" className="heroe rounded-[26px] border border-line-sutil bg-panel p-5 sm:p-6">
      <p aria-hidden className="cifra text-[88px] leading-[0.85] tracking-[-0.05em] text-marca-texto">
        {hoy.getDate()}
      </p>
      <div className="mt-4 flex items-end justify-between gap-3">
        <p className="font-display text-2xl font-semibold uppercase leading-none text-ink-900">
          {fecha(hoy, { month: 'long' })}
          <span className="mt-1 block text-xl font-normal text-ink-500">{hoy.getFullYear()}</span>
        </p>
        <p className="font-display text-2xl font-semibold uppercase leading-none text-ink-500">
          {fecha(hoy, { weekday: 'short' }).replace('.', '')}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1.5 text-center">
        {LETRAS.map((l, i) => <span key={i} aria-hidden className="text-2xs font-medium text-ink-500">{l}</span>)}
        {Array.from({ length: hueco }, (_, i) => <span key={`h${i}`} />)}
        {Array.from({ length: dias }, (_, i) => {
          const iso = toISODate(new Date(hoy.getFullYear(), hoy.getMonth(), i + 1));
          const sesion = sesiones.find((s) => s.date === iso);
          const partido = partidos.find((p) => p.date === iso);
          const hecho = conLista.has(iso);
          const sinLista = !hecho && !!sesion && iso < hoyISO;
          const porVenir = !!sesion && iso > hoyISO;

          const clases = cn(
            'mx-auto grid aspect-square w-full max-w-[42px] place-items-center rounded-full text-2xs font-medium tabular-nums',
            /* Hoy va relleno, pero no es un botón principal.
               escala-ok: sobre el azul de marca */
            iso === hoyISO ? 'bg-marca-solido font-semibold text-white'
              : partido ? 'border-2 border-warn text-ink-900'
                : hecho ? 'bg-ink-900 text-ink-0'
                  : sinLista ? 'border-2 border-dashed border-ink-500 text-ink-700'
                    : porVenir ? 'border-2 border-marca-texto text-ink-900'
                      : 'bg-ink-900/[0.06] text-ink-600',
          );
          const que = partido ? `partido contra ${partido.opponent}`
            : hecho ? 'lista pasada'
              : sinLista ? 'falta pasar lista'
                : sesion ? 'entrenamiento' : '';
          const a = partido ? `/app/partidos/${partido.id}` : sesion ? `/app/entrenamientos/${sesion.id}` : null;

          return a ? (
            <Link key={iso} to={a} aria-label={`Día ${i + 1}: ${que}`} title={que} className={clases}>{i + 1}</Link>
          ) : (
            <span key={iso} title={que || undefined} className={clases}>{i + 1}</span>
          );
        })}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-2xs text-ink-500">
        {[
          ['bg-ink-900', 'Lista pasada'],
          ['border-2 border-marca-texto', 'Entrenamiento'],
          ['border-2 border-warn', 'Partido'],
          ['border-2 border-dashed border-ink-500', 'Falta la lista'],
        ].map(([c, t]) => (
          <li key={t} className="flex items-center gap-1.5">
            <span aria-hidden className={cn('h-2.5 w-2.5 rounded-full', c)} />{t}
          </li>
        ))}
      </ul>
    </section>
  );
}
