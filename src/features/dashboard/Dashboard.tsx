/**
 * Inicio.
 *
 * La misma composición en el móvil y en el ordenador: el mes en puntos, tres
 * tarjetas con un número grande y lo que está pendiente. Ninguna cifra es
 * inventada y «sin datos» es una raya, no un cero.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus, ChevronsUpDown, ClipboardCheck, MoreHorizontal, Swords,
} from 'lucide-react';

import { Button, Dropdown, EmptyState, LinkButton, Panel, SectionHeader, Skeleton } from '@/components/ui';
import { cn, longDate, relativeTime, toISODate, today } from '@/lib/utils';
import { useAnchura } from '@/components/layout/AppShell';
import { CreateMenu } from '@/components/layout/CreateMenu';
import { CalendarioPuntos } from './CalendarioPuntos';
import { hayGuia, PrimerosPasos } from './PrimerosPasos';
import { Pendientes } from './Pendientes';
import { Asistencia, Disponibles, Siguiente } from './Widgets';
import { useInicio } from './datos';

export default function Dashboard() {
  useAnchura('ancho');
  const d = useInicio();
  const [creando, setCreando] = useState(false);
  const { data, loading, loadError, actions, setTeamId, teams, equipo, admin, nombre } = d;

  if (loading) {
    return (
      <div className="pliego min-h-[70vh] space-y-4 pt-4">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-[320px] w-full" />
        <Skeleton className="h-[200px] w-full" />
      </div>
    );
  }

  if (loadError) {
    return (
      <Panel className="border-bad/25 bg-bad/5 p-5">
        <h2 className="text-md font-semibold text-bad">No hemos podido cargar tus datos</h2>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-bad/90">{loadError}</p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => void actions.refresh()}>
          Reintentar
        </Button>
      </Panel>
    );
  }

  /* ── Sin equipos todavía ─────────────────────────────────────────────── */
  if (teams.length === 0) {
    return (
      <div className="pliego min-h-[70vh] space-y-6 pt-4" style={{ paddingBottom: 'var(--hueco-inferior)' }}>
        <PrimerosPasos />
        <Saludo nombre={nombre} />
        {/* Con la guía delante esto sobra: su primer paso dice lo mismo. */}
        {!hayGuia(data) && (
          <Panel className="px-4 py-1">
            <EmptyState
              title={admin ? 'Empieza creando el primer equipo' : 'Todavía no tienes ningún equipo asignado'}
              description={
                admin
                  ? 'Todo lo demás cuelga de un equipo: la plantilla, el calendario y las sesiones.'
                  : 'La administración del club tiene que asignarte el tuyo.'
              }
              action={admin ? <LinkButton to="/app/equipo-tecnico/nuevo-equipo" size="sm">Crear equipo</LinkButton> : undefined}
            />
          </Panel>
        )}
      </div>
    );
  }

  return (
    <div className="pliego min-h-[70vh] space-y-5 pt-4" style={{ paddingBottom: 'var(--hueco-inferior)' }}>
      <Saludo
        nombre={nombre}
        equipo={equipo?.name}
        equipos={teams.map((t) => ({ id: t.id, name: t.name }))}
        onEquipo={setTeamId}
      />

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* En el teléfono lo siguiente va antes que el mes. */}
        <div className="order-2 lg:order-1">
          <CalendarioPuntos data={data} teamIds={equipo ? [equipo.id] : []} />
        </div>
        <div className="order-1 space-y-3 lg:order-2">
          <Siguiente d={d} />
          <div className="grid grid-cols-2 gap-3">
            <Asistencia d={d} />
            <Disponibles d={d} />
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[420px] grid-cols-4 gap-1 lg:hidden">
        <Disco a="/app/entrenamientos" icono={<ClipboardCheck size={21} />} nombre="Pasar asistencia">Asistencia</Disco>
        <Disco a="/app/entrenamientos/nuevo" icono={<CalendarPlus size={21} />} nombre="Apuntar un entrenamiento">Entreno</Disco>
        <Disco a="/app/partidos/nuevo" icono={<Swords size={21} />} nombre="Apuntar un partido">Partido</Disco>
        <Disco onClick={() => setCreando(true)} icono={<MoreHorizontal size={21} />} nombre="Más cosas que crear">Más</Disco>
      </div>
      <CreateMenu open={creando} onClose={() => setCreando(false)} />

      <PrimerosPasos />
      <div className="grid gap-6 lg:grid-cols-2">
        <Pendientes d={d} />
        {/* La actividad cuenta lo que ya pasó: sólo donde sobra sitio. */}
        <section className="hidden lg:block">
          <SectionHeader title="Actividad reciente" />
          {data.activity.length === 0 ? (
            <p className="mt-2 text-base text-ink-500">Todavía no hay movimiento.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {data.activity.slice(0, 5).map((a) => (
                <li key={a.id}>
                  {a.link ? (
                    <Link to={a.link} className="text-sm leading-snug text-ink-700 hover:text-ink-900">{a.text}</Link>
                  ) : (
                    <p className="text-sm leading-snug text-ink-700">{a.text}</p>
                  )}
                  <p className="mt-0.5 text-2xs text-ink-500">{relativeTime(a.at)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Piezas ─────────────────────────────────── */

function Disco({
  a, onClick, icono, nombre, children,
}: {
  a?: string;
  onClick?: () => void;
  icono: React.ReactNode;
  /** El nombre entero, para quien no ve la pantalla. */
  nombre: string;
  children: React.ReactNode;
}) {
  const dentro = (
    <>
      <span className="grid h-[58px] w-[58px] place-items-center rounded-full border border-line-sutil bg-raised text-ink-900 transition-transform group-active:scale-95">
        {icono}
      </span>
      <span className="text-xs font-medium leading-none text-ink-900">{children}</span>
    </>
  );
  const clases = 'group flex flex-col items-center gap-2.5 py-1';
  return a ? (
    <Link to={a} aria-label={nombre} className={clases}>{dentro}</Link>
  ) : (
    <button type="button" onClick={onClick} aria-label={nombre} className={clases}>{dentro}</button>
  );
}

/**
 * El saludo, en una línea.
 *
 * Ocupaba 52 px de alto más la fecha encima: la pieza más grande de la
 * pantalla para decir algo que no cambia nunca. Ahora la fecha y el nombre
 * van en el mismo bloque de treinta y pico píxeles, y al lado —no debajo— el
 * selector de equipo, que en el móvil era lo único que obligaba a abrir el
 * menú entero para cambiar de equipo.
 */
function Saludo({
  nombre, equipo, equipos, onEquipo,
}: {
  nombre: string;
  equipo?: string;
  equipos?: { id: string; name: string }[];
  onEquipo?: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h1 className="truncate font-display text-xl font-semibold tracking-[-0.016em] text-ink-900 sm:text-2xl">
          {nombre ? `Hola, ${nombre}` : 'Hola'}
        </h1>
        <p className="mt-0.5 truncate text-sm text-ink-500">
          {longDate(toISODate(today()))}
          {equipo ? ` · ${equipo}` : ''}
        </p>
      </div>

      {/* Con un solo equipo no hay nada que elegir, así que no hay selector. */}
      {equipos && equipos.length > 1 && onEquipo && (
        <Dropdown
          className="w-[220px]"
          trigger={
            <button className="flex h-9 max-w-[62vw] items-center gap-2 rounded-xl border border-line bg-panel px-3 text-sm font-medium text-ink-800 transition-colors hover:bg-raised">
              <span className="truncate">{equipo ?? 'Equipo'}</span>
              <ChevronsUpDown size={14} className="shrink-0 text-ink-500" />
            </button>
          }
        >
          {(close) => (
            <>
              <p className="eyebrow px-2.5 py-1.5">Cambiar de equipo</p>
              {equipos.map((t) => (
                <button
                  key={t.id}
                  onClick={() => { onEquipo(t.id); close(); }}
                  className={cn(
                    'block w-full truncate rounded px-2.5 py-2 text-left text-base transition-colors',
                    t.name === equipo ? 'bg-ink-900/[0.08] font-medium text-ink-900' : 'text-ink-700 hover:bg-surface',
                  )}
                >
                  {t.name}
                </button>
              ))}
            </>
          )}
        </Dropdown>
      )}
    </div>
  );
}
