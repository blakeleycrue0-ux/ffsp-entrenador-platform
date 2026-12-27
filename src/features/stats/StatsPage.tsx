/**
 * Analíticas.
 * ---------------------------------------------------------------------------
 * Todo lo que aparece aquí sale de lo que habéis registrado. Nada se estima,
 * nada se predice y **lo que falta no se convierte en un cero**: si no hay dato
 * se escribe «sin datos» y se explica por qué.
 *
 * Cada cifra dice cómo se calcula, para que nadie tome una decisión sobre un
 * número que no entiende.
 */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useClub } from '@/store/store';
import {
  attendanceTrend, playerAttendance, rateOfMarks, squadOf, summarizeRecord, teamAttendanceRate, visibleTeams,
  type PlayerAttendance,
} from '@/store/selectors';
import {
  Desplegable, EmptyState, PageHeader, Panel, PanelHeader, Segmented, Select, Tabs, Tooltip,
} from '@/components/ui';
import { Avatar, Meter } from '@/components/ui';
import { BarTrend, LineTrend } from '@/components/domain/Charts';
import { cn, dayShort, shortDate } from '@/lib/utils';
import { useAnchura } from '@/components/layout/AppShell';
import { ResumenDeTemporada, TablaDePlantilla } from './Temporada';

/** Un porcentaje que puede no existir. Nunca se dibuja como 0 %. */
const Pct = ({ value, className }: { value: number | null; className?: string }) =>
  value === null ? (
    <span className={cn('text-ink-500', className)}>Sin datos</span>
  ) : (
    <span className={cn('tabular-nums', className)}>{value}%</span>
  );

type Periodo = '4' | '8' | 'todo';

export default function StatsPage() {
  /* El ancho lo decide la tarea, no la pantalla. */
  useAnchura('ancho');
  const { data, teamId, setTeamId } = useClub();
  const teams = visibleTeams(data);
  const [periodo, setPeriodo] = useState<Periodo>('8');
  const [vista, setVista] = useState('resumen');

  const team = teams.find((t) => t.id === teamId);
  const squad = useMemo(() => squadOf(data, teamId).filter((p) => !p.archivedAt), [data, teamId]);

  const records = useMemo(
    () => data.attendance.filter((a) => a.teamId === teamId).sort((a, b) => a.date.localeCompare(b.date)),
    [data.attendance, teamId],
  );

  const n = periodo === 'todo' ? records.length : Number(periodo);
  const rows = useMemo(() => playerAttendance(data, teamId, n), [data, teamId, n]);
  const trend = useMemo(() => attendanceTrend(data, teamId, n), [data, teamId, n]);

  const rate = teamAttendanceRate(data, teamId, n);
  /** Mismo número de sesiones, pero las anteriores: sirve para comparar. */
  const previous = useMemo(() => {
    const older = records.slice(0, Math.max(0, records.length - n));
    if (older.length === 0) return null;
    return rateOfMarks(older.slice(-n).flatMap((r) => Object.values(r.marks).map((e) => e.mark)));
  }, [records, n]);

  const delta = rate !== null && previous !== null ? rate - previous : null;

  const medibles = rows.filter((r) => r.computable > 0);
  const best = [...medibles].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0)).slice(0, 5);
  const worst = [...medibles].sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0)).slice(0, 5);
  /** Sólo por ausencias SIN AVISAR. El porcentaje ya cuenta las justificadas y
      las lesiones como faltas, así que mirarlo aquí pondría a quien está
      lesionada en la lista de «merecen una conversación». */
  const atencion = rows.filter((r) => r.streak >= 2 || (r.computable >= 3 && r.absent / r.computable > 0.4));
  const sinDatos = rows.filter((r) => r.computable === 0);

  const selector = (
    <Select variante="filtro" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
      {teams.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </Select>
  );

  const pestañas = (
    <Tabs
      className="mb-4 print:hidden"
      value={vista}
      onChange={setVista}
      tabs={[
        { id: 'resumen', label: 'Resumen' },
        { id: 'plantilla', label: 'Jugadoras' },
        { id: 'asistencia', label: 'Asistencia' },
      ]}
    />
  );

  if (vista !== 'asistencia' || records.length === 0) {
    return (
      <>
        <PageHeader actions={selector} />
        {pestañas}
        {vista === 'resumen' && <ResumenDeTemporada teamId={teamId} />}
        {vista === 'plantilla' && <TablaDePlantilla teamId={teamId} />}
        {vista === 'asistencia' && <Panel>
          <EmptyState size="pleno"
            title="Todavía no hay asistencia registrada"
            description="Pasa lista en un par de entrenamientos y aquí aparecerá la evolución del equipo. No mostramos cifras hasta que existan."
          />
        </Panel>}
      </>
    );
  }

  return (
    <>
      <PageHeader
        actions={
          <>
            <Segmented<Periodo>
              value={periodo}
              onChange={setPeriodo}
              options={[
                { id: '4', label: 'Últimas 4' },
                { id: '8', label: 'Últimas 8' },
                { id: 'todo', label: 'Todo' },
              ]}
            />
            {selector}
          </>
        }
      />
      {pestañas}

      {/* ── Las cifras ───────────────────────────────────────────────────────
          Cuatro cifras, no cuatro tarjetas. Estaban cada una dentro de su caja
          con su borde y su fondo, y cuatro cajas iguales en fila no ordenan
          nada: lo que las separa ahora es un filete y el aire, y lo que manda
          es el tamaño del número. Es la misma información con mucho menos
          dibujo alrededor. */}
      {/* DOS COLUMNAS DESDE EL MÓVIL. En una sola, estas cuatro cifras con su
          número a 40 px y su explicación debajo ocupaban cuatrocientos
          píxeles de alto antes de que se viera un solo gráfico: había que
          desplazarse para llegar a lo que la pantalla viene a contar. En dos
          columnas caben en la mitad y se comparan entre ellas, que es para lo
          que están juntas. */}
      <dl className="grid grid-cols-2 gap-x-5 gap-y-6 border-y border-line-sutil py-6 sm:gap-x-8 xl:grid-cols-4 xl:divide-x xl:divide-line-sutil">
        {[
          {
            label: 'Asistencia media',
            value: <Pct value={rate} />,
            hint: (
              <>
                {records.length === 1 ? '1 sesión registrada' : `${records.length} sesiones registradas`}
                {delta !== null && (
                  <>
                    {' · '}
                    <span className={delta >= 0 ? 'text-ink-800' : 'text-warn'}>
                      {delta >= 0 ? '+' : ''}
                      {delta} puntos respecto al periodo anterior
                    </span>
                  </>
                )}
              </>
            ),
          },
          {
            label: 'En plantilla',
            value: squad.length,
            hint: `${squad.filter((p) => !['disponible', 'duda'].includes(p.availability.status)).length} no disponibles hoy`,
          },
          {
            label: 'Mejor asistencia',
            value: best[0] ? <Pct value={best[0].rate} /> : '—',
            hint: best[0]?.player.shortName ?? 'Sin datos suficientes',
          },
          {
            label: 'Con ausencias repetidas',
            value: atencion.length,
            hint: 'Dos faltas seguidas sin avisar, o más del 40 % sin avisar con tres sesiones o más',
            alerta: atencion.length > 0,
          },
        ].map((c, i) => (
          <div key={c.label} className={cn('min-w-0', i > 0 && 'xl:pl-8')}>
            <dt className="eyebrow">{c.label}</dt>
            <dd className={cn('cifra mt-2 text-3xl sm:text-4xl', c.alerta && 'text-warn')}>{c.value}</dd>
            <dd className="mt-2 text-sm leading-relaxed text-ink-600">{c.hint}</dd>
          </div>
        ))}
      </dl>

      {/* LA EXPLICACIÓN SE QUEDA, PERO PLEGADA. Son dos párrafos de cincuenta
          palabras que SÍ hacen falta —un porcentaje de asistencia sin decir
          cómo se calcula es un número que cada uno interpreta a su manera, y
          lo de «esto no es rendimiento» es una promesa que esta plataforma
          hace y hay que poder leer—. Pero se leen una vez en la vida y
          estaban ocupando sitio en todas las visitas. Detrás de «Más
          opciones», que es donde está lo avanzado en el resto de la
          aplicación. */}
      <Desplegable
        className="mt-3"
        titulo="Cómo se calculan estas cifras"
        pista="Y qué NO dicen"
      >
        <p className="text-base leading-relaxed text-ink-700">
          El porcentaje es «veces que vino» entre «veces que se pasó lista». Faltar cuenta como
          no haber venido, también si la falta está justificada o es por lesión: el motivo se ve
          al lado. Llegar tarde cuenta como haber venido. Las sesiones sin lista no cuentan.
        </p>
        <p className="text-base leading-relaxed text-ink-700">
          Estas cifras describen la asistencia, no el rendimiento. La plataforma no calcula carga
          física, riesgo de lesión ni proyecciones: sólo cuenta lo que habéis anotado.
        </p>
      </Desplegable>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <PanelHeader
            title="Evolución de la asistencia"
            description="Cada punto es una sesión con lista pasada."
          />
          <div className="p-4">
            {trend.length < 2 ? (
              <p className="py-10 text-center text-base text-muted">
                Hacen falta al menos dos sesiones con lista para dibujar una evolución.
              </p>
            ) : (
              <LineTrend points={trend} height={150} />
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Sesión a sesión" description="Las últimas registradas." />
          <div className="p-4">
            <BarTrend
              data={records
                .slice(-6)
                .map((r) => ({ r, s: summarizeRecord(r, squad.length) }))
                .filter(({ s }) => s.rate !== null)
                .map(({ r, s }) => ({ label: dayShort(r.date), value: s.rate as number }))}
            />
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <RankingPanel title="Mayor asistencia" rows={best} tone="solid" />
        <RankingPanel title="Menor asistencia" rows={worst} tone="bad" detail />
      </div>

      {atencion.length > 0 && (
        <Panel className="mt-3 border-warn/40">
          <PanelHeader
            title="Merecen una conversación"
            description="Dos o más faltas seguidas sin avisar, o más del 40 % sin avisar con al menos tres sesiones. Es un punto de partida para hablar, no una conclusión."
          />
          <ul className="divide-y divide-line">
            {atencion.map((r) => (
              <li key={r.player.id}>
                <Link
                  to={`/app/plantilla/${r.player.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface"
                >
                  <Avatar name={r.player.name} size={30} badge={r.player.number} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium text-ink-900">
                      {r.player.shortName}
                    </span>
                    <span className="block text-sm text-muted">
                      {r.streak >= 2
                        ? `${r.streak} faltas seguidas`
                        : `${r.absent} de ${r.computable} sesiones sin avisar`}
                    </span>
                  </span>
                  <Pct value={r.rate} className="text-base font-semibold" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {sinDatos.length > 0 && (
        <Panel className="mt-3 px-4 py-3">
          <p className="text-sm leading-relaxed text-ink-700">
            <strong className="font-medium">Sin datos en este periodo:</strong>{' '}
            {sinDatos.map((r) => r.player.shortName).join(', ')}. No aparecen en los porcentajes
            porque no se ha pasado lista con ellas. No
            significa que su asistencia sea del 0 %.
          </p>
        </Panel>
      )}

      {/* Detalle por sesión */}
      <Panel className="mt-3 overflow-hidden">
        <PanelHeader
          title="Detalle por sesión"
          description={`${team?.name ?? ''}${team?.season ? ` · temporada ${team.season}` : ''}`}
        />
        <div className="overflow-x-auto">
          <table className="grid-table min-w-[600px]">
            <thead>
              <tr>
                <th>Fecha</th>
                <th className="text-right">Presentes</th>
                <th className="text-right">Tarde</th>
                <th className="text-right">Justificadas</th>
                <th className="text-right">Ausentes</th>
                <th className="text-right">Sin registrar</th>
                <th className="text-right">Asistencia</th>
              </tr>
            </thead>
            <tbody>
              {[...records].reverse().map((r) => {
                const s = summarizeRecord(r, squad.length);
                return (
                  <tr key={r.id}>
                    <td className="text-ink-700">
                      {shortDate(r.date)} <span className="text-ink-500">· {dayShort(r.date)}</span>
                    </td>
                    <td className="text-right tabular-nums text-ok">{s.present}</td>
                    <td className="text-right tabular-nums">{s.late || <span className="text-ink-500">—</span>}</td>
                    <td className="text-right tabular-nums">{s.justified || <span className="text-ink-500">—</span>}</td>
                    <td className="text-right tabular-nums text-bad">{s.absent}</td>
                    <td className="text-right tabular-nums text-ink-500">{s.unregistered}</td>
                    <td className="text-right font-semibold">
                      <Pct value={s.rate} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

    </>
  );
}

function RankingPanel({
  title, rows, tone, detail,
}: { title: string; rows: PlayerAttendance[]; tone: 'solid' | 'bad'; detail?: boolean }) {
  return (
    <Panel>
      <PanelHeader title={title} />
      {rows.length === 0 ? (
        <EmptyState title="Sin datos suficientes" description="Hace falta al menos una sesión con lista pasada." />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((r, i) => (
            <li key={r.player.id}>
              <Link
                to={`/app/plantilla/${r.player.id}`}
                className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface"
              >
                <span className="w-4 text-center text-sm font-semibold tabular-nums text-ink-500">{i + 1}</span>
                <Avatar name={r.player.name} size={30} badge={r.player.number} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-medium text-ink-900">
                    {r.player.shortName}
                  </span>
                  {detail ? (
                    <span className="block text-sm text-muted">
                      {r.computable - r.present - r.late} de {r.computable} sin venir
                      {r.justified > 0 && ` · ${r.justified} justificada${r.justified === 1 ? '' : 's'}`}
                      {r.injured > 0 && ` · ${r.injured} por lesión`}
                    </span>
                  ) : (
                    <Meter value={r.rate ?? 0} tone={tone} className="mt-1.5" height={4} />
                  )}
                </span>
                <Tooltip label={`${r.present + r.late} de ${r.computable} sesiones`}>
                  <Pct value={r.rate} className="text-base font-semibold" />
                </Tooltip>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
