/**
 * La temporada entera: el resumen del equipo y la tabla de toda la plantilla.
 * Todo sale de listas pasadas, resultados y convocatorias; lo que no está
 * apuntado se enseña como que no está, no como un cero.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Download, Printer } from 'lucide-react';
import { useClub } from '@/store/store';
import { rateOfMarks, squadOf, teamAttendanceRate } from '@/store/selectors';
import { balanceDe, enPartidos, tanteo } from '@/store/partidos';
import { useDeporte } from '@/services/useDeporte';
import { Button, Panel, PanelHeader, StatTile } from '@/components/ui';
import { BarTrend } from '@/components/domain/Charts';
import { cn } from '@/lib/utils';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const SIGNO = { G: 'bg-ok/15 text-ok', E: 'bg-warn/15 text-warn', P: 'bg-bad/15 text-bad' } as const;

export function ResumenDeTemporada({ teamId }: { teamId: string }) {
  const { data, setTeamId } = useClub();
  const { tantos } = tanteo(useDeporte().code);
  const b = balanceDe(data, teamId);
  const asistencia = teamAttendanceRate(data, teamId, Number.MAX_SAFE_INTEGER);

  /* Por meses: todas las marcas del mes juntas. */
  const porMes = new Map<string, Parameters<typeof rateOfMarks>[0]>();
  for (const a of [...data.attendance].sort((x, y) => x.date.localeCompare(y.date))) {
    if (a.teamId !== teamId) continue;
    const mes = a.date.slice(0, 7);
    porMes.set(mes, [...(porMes.get(mes) ?? []), ...Object.values(a.marks).map((m) => m.mark)]);
  }
  const meses = [...porMes]
    .map(([mes, marcas]) => ({ label: MESES[Number(mes.slice(5)) - 1], value: rateOfMarks(marcas) }))
    .filter((m): m is { label: string; value: number } => m.value !== null)
    .slice(-8);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatTile label="Asistencia" value={asistencia === null ? 'Sin datos' : `${asistencia}%`} hint="toda la temporada" />
        <StatTile label="Partidos" value={b.jugados} hint={`${b.ganados} G · ${b.empatados} E · ${b.perdidos} P`} />
        <StatTile label={`${tantos} a favor`} value={b.jugados ? b.aFavor : '—'} hint={b.jugados ? `${b.enContra} en contra` : 'sin resultados'} />
        <StatTile
          label="Diferencia"
          value={b.jugados ? `${b.aFavor - b.enContra > 0 ? '+' : ''}${b.aFavor - b.enContra}` : '—'}
          hint={b.jugados ? `${Math.round((b.ganados / b.jugados) * 100)}% de victorias` : 'sin resultados'}
        />
      </div>

      <Panel className="p-4">
        <h2 className="text-base font-semibold">Racha</h2>
        {b.ultimos.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-ink-500">
            Cuando apuntes el resultado de un partido (en su ficha, pestaña «Resultado») saldrá aquí.
          </p>
        ) : (
          <div className="mt-3 flex gap-2" aria-label="Últimos resultados, del más antiguo al más reciente">
            {b.ultimos.map((s, i) => (
              <span key={i} className={cn('grid h-9 w-9 place-items-center rounded-full text-sm font-semibold', SIGNO[s])}>{s}</span>
            ))}
          </div>
        )}
      </Panel>

      {meses.length > 0 && (
        <Panel>
          <PanelHeader title="Asistencia por meses" />
          <div className="p-4"><BarTrend data={meses} height={130} /></div>
        </Panel>
      )}

      {data.teams.length > 1 && (
        <Panel>
          <PanelHeader title="Todos los equipos del club" />
          <ul className="divide-y divide-line">
            {data.teams.map((t) => {
              const r = balanceDe(data, t.id);
              const a = teamAttendanceRate(data, t.id, Number.MAX_SAFE_INTEGER);
              return (
                <li key={t.id}>
                  <button
                    type="button" onClick={() => setTeamId(t.id)} aria-current={t.id === teamId}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-raised"
                  >
                    <span className={cn('min-w-0 flex-1 truncate text-base text-ink-900', t.id === teamId && 'font-semibold')}>{t.name}</span>
                    <span className="shrink-0 text-sm tabular-nums text-ink-500">{r.ganados}-{r.empatados}-{r.perdidos}</span>
                    <span className="w-20 shrink-0 text-right text-sm tabular-nums text-ink-800">{a === null ? 'Sin listas' : `${a}%`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}

type Clave = 'nombre' | 'asistencia' | 'convocatorias' | 'partidos' | 'minutos' | 'tantos' | 'asistencias' | 'amarillas' | 'rojas';

export function TablaDePlantilla({ teamId }: { teamId: string }) {
  const { data } = useClub();
  const { tantos, tarjetas } = tanteo(useDeporte().code);
  const [orden, setOrden] = useState<{ por: Clave; baja: boolean }>({ por: 'asistencia', baja: true });
  const equipo = data.teams.find((t) => t.id === teamId);

  const columnas: [Clave, string][] = [
    ['asistencia', 'Entreno %'], ['convocatorias', 'Convoc.'], ['partidos', 'Partidos'], ['minutos', 'Minutos'],
    ['tantos', tantos], ['asistencias', 'Asist.'],
    ...(tarjetas ? [['amarillas', 'Amar.'], ['rojas', 'Rojas']] as [Clave, string][] : []),
  ];

  const listas = data.attendance.filter((a) => a.teamId === teamId);
  const filas = squadOf(data, teamId).filter((p) => !p.archivedAt).map((p) => ({
    id: p.id,
    nombre: p.name,
    asistencia: rateOfMarks(listas.map((l) => l.marks[p.id]?.mark ?? 'sin_registrar')),
    ...enPartidos(data, p.id),
  }));
  filas.sort((a, b) => {
    const d = orden.por === 'nombre'
      ? a.nombre.localeCompare(b.nombre, 'es')
      : (a[orden.por] ?? -1) - (b[orden.por] ?? -1);
    return orden.baja ? -d : d;
  });

  const ordenar = (por: Clave) =>
    setOrden((o) => ({ por, baja: o.por === por ? !o.baja : por !== 'nombre' }));

  const descargar = () => {
    /* Punto y coma y BOM: así Excel en español lo abre en columnas y con
       tildes. Un nombre que empiece por «=» se escribe como texto: los nombres
       pueden venir de un formulario que rellena cualquiera. */
    const celda = (v: unknown) => {
      let t = v === null || v === undefined ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const lineas = [
      ['Jugadora', ...columnas.map(([, n]) => n)],
      ...filas.map((f) => [f.nombre, ...columnas.map(([k]) => f[k])]),
    ].map((l) => l.map(celda).join(';'));
    const url = URL.createObjectURL(new Blob([`\uFEFF${lineas.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantilla-${(equipo?.name ?? 'equipo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const Cabeza = ({ k, texto, izquierda }: { k: Clave; texto: string; izquierda?: boolean }) => (
    <th aria-sort={orden.por === k ? (orden.baja ? 'descending' : 'ascending') : 'none'} className={izquierda ? '' : 'text-right'}>
      <button type="button" onClick={() => ordenar(k)} className="inline-flex min-h-[36px] items-center gap-1 uppercase">
        {texto}
        {orden.por === k && (orden.baja ? <ArrowDown size={11} /> : <ArrowUp size={11} />)}
      </button>
    </th>
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-2 print:hidden">
        <Button variant="secondary" size="sm" icon={<Download size={15} />} onClick={descargar}>Excel</Button>
        <Button variant="secondary" size="sm" icon={<Printer size={15} />} onClick={() => window.print()}>Imprimir o PDF</Button>
      </div>
      <Panel className="overflow-hidden">
        <PanelHeader title={equipo?.name ?? 'Plantilla'} description="Toca una columna para ordenar." />
        <div className="overflow-x-auto">
          <table className="grid-table min-w-[640px] print:min-w-0">
            <thead>
              <tr>
                <Cabeza k="nombre" texto="Jugadora" izquierda />
                {columnas.map(([k, n]) => <Cabeza key={k} k={k} texto={n} />)}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id}>
                  <td className="sticky left-0 bg-panel">
                    <Link to={`/app/plantilla/${f.id}`} className="block max-w-[9rem] truncate font-medium text-ink-900">{f.nombre}</Link>
                  </td>
                  {columnas.map(([k]) => (
                    <td key={k} className="text-right tabular-nums">
                      {f[k] === null ? <span className="text-ink-500">—</span> : f[k]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
