import { Suspense, lazy } from 'react';
import { cargaDiferida } from '@/lib/cargaDiferida';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { useClub } from '@/store/store';
import { isClubAdmin } from '@/store/selectors';
import { Wordmark } from '@/components/ui/Brand';
import { RequireCodigo } from '@/features/passcode/RequireCodigo';
import { Canonico } from '@/components/Canonico';
import { AvisoDeCookies, Medicion } from '@/features/legal/Medicion';

// Rutas con carga diferida: la primera pantalla llega antes y cada módulo
// (analíticas, constructor de sesiones…) se descarga sólo si se usa.
const Landing = lazy(cargaDiferida(() => import('@/features/landing/Landing')));
const Login = lazy(cargaDiferida(() => import('@/features/auth/Login')));
const Dashboard = lazy(cargaDiferida(() => import('@/features/dashboard/Dashboard')));
const TeamsPage = lazy(cargaDiferida(() => import('@/features/teams/TeamsPage')));
const TeamDetail = lazy(cargaDiferida(() => import('@/features/teams/TeamDetail')));
const TeamEditor = lazy(cargaDiferida(() => import('@/features/teams/TeamEditor')));
const ClubAdminPage = lazy(cargaDiferida(() => import('@/features/admin/ClubAdminPage')));
const PlayersPage = lazy(cargaDiferida(() => import('@/features/players/PlayersPage')));
const PlayerDetail = lazy(cargaDiferida(() => import('@/features/players/PlayerDetail')));
const PlayerEditor = lazy(cargaDiferida(() => import('@/features/players/PlayerEditor')));
const AvailabilityPage = lazy(cargaDiferida(() => import('@/features/availability/AvailabilityPage')));
const CalendarPage = lazy(cargaDiferida(() => import('@/features/calendar/CalendarPage')));
const SessionsPage = lazy(cargaDiferida(() => import('@/features/sessions/SessionsPage')));
const SessionDetail = lazy(cargaDiferida(() => import('@/features/sessions/SessionDetail')));
const SessionBuilder = lazy(cargaDiferida(() => import('@/features/sessions/SessionBuilder')));
const NuevoEntrenamiento = lazy(cargaDiferida(() => import('@/features/sessions/NuevoEntrenamiento')));
const DrillsPage = lazy(cargaDiferida(() => import('@/features/drills/DrillsPage')));
const DrillDetail = lazy(cargaDiferida(() => import('@/features/drills/DrillDetail')));
const DrillEditor = lazy(cargaDiferida(() => import('@/features/drills/DrillEditor')));
const MatchesPage = lazy(cargaDiferida(() => import('@/features/matches/MatchesPage')));
const MatchDetail = lazy(cargaDiferida(() => import('@/features/matches/MatchDetail')));
const MatchEditor = lazy(cargaDiferida(() => import('@/features/matches/MatchEditor')));
const AttendancePage = lazy(cargaDiferida(() => import('@/features/attendance/AttendancePage')));
const StatsPage = lazy(cargaDiferida(() => import('@/features/stats/StatsPage')));
const CuotasPage = lazy(cargaDiferida(() => import('@/features/cuotas/CuotasPage')));
const InscripcionesPage = lazy(cargaDiferida(() => import('@/features/inscripciones/InscripcionesPage')));
const FormularioDeInscripcion = lazy(cargaDiferida(() => import('@/features/inscripciones/FormularioDeInscripcion')));
const ConvocatoriaPublica = lazy(cargaDiferida(() => import('@/features/matches/ConvocatoriaPublica')));
const SettingsPage = lazy(cargaDiferida(() => import('@/features/settings/SettingsPage')));
const BillingPage = lazy(cargaDiferida(() => import('@/features/billing/BillingPage')));
const ProfilePage = lazy(cargaDiferida(() => import('@/features/settings/ProfilePage')));
const LegalPage = lazy(cargaDiferida(() => import('@/features/legal/LegalPage')));
const Onboarding = lazy(cargaDiferida(() => import('@/features/onboarding/Onboarding')));
const EntrenadorPage = lazy(cargaDiferida(() => import('@/features/coach/EntrenadorPage')));

/** Pantalla de arranque mientras se comprueba la sesión y se cargan los datos. */
function Booting() {
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-panel">
      <div className="flex flex-col items-center gap-4">
        <Wordmark size="lg" showSubtitle={false} />
        <div className="h-0.5 w-24 overflow-hidden rounded-full bg-ink-100">
          <div className="skeleton h-full w-full" />
        </div>
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { userId, loading } = useClub();
  const location = useLocation();
  if (loading && !userId) return <Booting />;
  if (!userId) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

/**
 * La plataforma es para cualquier club, así que lo primero es tener uno. Quien
 * entra sin pertenecer a ninguno crea el suyo; quien llega invitada ya viene
 * dentro y no ve esta pantalla.
 */
function RequireClub({ children }: { children: React.ReactNode }) {
  const { data, loading } = useClub();
  if (loading) return <Booting />;
  if (!data.club && data.teams.length === 0) return <Onboarding />;
  return <>{children}</>;
}

/**
 * La sección «Equipo técnico» muestra la gestión del club a quien puede
 * administrarlo y, al resto, sus equipos y con quién los comparte.
 */
function StaffSection() {
  const { data, loading } = useClub();
  if (loading) return <Booting />;
  return isClubAdmin(data) ? <ClubAdminPage /> : <TeamsPage />;
}

/** Administración del club: crear equipos y gestionar el cuerpo técnico. */
function RequireClubAdmin({ children }: { children: React.ReactNode }) {
  const { data, loading } = useClub();
  if (loading) return <Booting />;
  if (!isClubAdmin(data)) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Suspense fallback={<Booting />}>
      {/* Las dos piezas de la medición van FUERA de `Routes` y por encima de
          todo: tienen que enterarse de cada cambio de ruta, y las dos deciden
          por sí mismas que dentro de `/app` no hacen nada. */}
      <Medicion />
      {/* Mantiene al día la dirección canónica al cambiar de ruta. No pinta
          nada: sólo dos etiquetas de la cabecera. */}
      <Canonico />
      <AvisoDeCookies />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/entrar" element={<Login />} />
        <Route path="/aviso-legal" element={<LegalPage />} />
        <Route path="/privacidad" element={<LegalPage />} />

        {/* EL FORMULARIO DE INSCRIPCIÓN VA AQUÍ FUERA, Y ES LO IMPORTANTE DE
            ESTA RUTA. Lo abre una familia que no tiene cuenta ni la va a
            tener: si estuviera dentro de `/app` se encontraría con `RequireAuth`
            y acabaría en la pantalla de entrar, que es el final del camino
            para alguien a quien le han mandado un enlace por WhatsApp.
            Tampoco lleva `AppShell`: ni menú, ni barra de abajo, ni buscador
            —nada donde pulsar que le pida una contraseña que no tiene—. */}
        <Route path="/inscripcion/:token" element={<FormularioDeInscripcion />} />
        {/* Igual de fuera: la abre una familia desde el grupo, sin cuenta. */}
        <Route path="/convocatoria/:token" element={<ConvocatoriaPublica />} />

        <Route
          path="/app"
          element={
            <RequireAuth>
              {/* El candado va por delante de todo lo que hay dentro de la
                  sesión, incluida la creación del club: si la cuenta tiene
                  código, no se enseña nada sin escribirlo. */}
              <RequireCodigo>
                <RequireClub>
                  <AppShell />
                </RequireClub>
              </RequireCodigo>
            </RequireAuth>
          }
        >
          <Route index element={<Dashboard />} />

          <Route path="calendario" element={<CalendarPage />} />

          <Route path="plantilla" element={<PlayersPage />} />
          <Route path="plantilla/nueva" element={<PlayerEditor />} />
          <Route path="plantilla/:playerId" element={<PlayerDetail />} />
          <Route path="plantilla/:playerId/editar" element={<PlayerEditor />} />

          <Route path="disponibilidad" element={<AvailabilityPage />} />

          <Route path="entrenamientos" element={<SessionsPage />} />
          <Route path="entrenamientos/nuevo" element={<NuevoEntrenamiento />} />
          <Route path="entrenamientos/:sessionId" element={<SessionDetail />} />
          <Route path="entrenamientos/:sessionId/editar" element={<SessionBuilder />} />
          <Route path="entrenamientos/:sessionId/asistencia" element={<AttendancePage />} />

          <Route path="ejercicios" element={<DrillsPage />} />
          <Route path="ejercicios/nuevo" element={<DrillEditor />} />
          <Route path="ejercicios/:drillId" element={<DrillDetail />} />
          <Route path="ejercicios/:drillId/editar" element={<DrillEditor />} />


          <Route path="partidos" element={<MatchesPage />} />
          <Route path="partidos/nuevo" element={<MatchEditor />} />
          <Route path="partidos/:matchId" element={<MatchDetail />} />
          <Route path="partidos/:matchId/editar" element={<MatchEditor />} />

          <Route path="analiticas" element={<StatsPage />} />
          <Route path="cuotas" element={<CuotasPage />} />
          <Route path="inscripciones" element={<InscripcionesPage />} />
          {/* EL ASISTENTE TENÍA SERVIDOR Y NO TENÍA PUERTA. La función, el
              contexto y esta pantalla estaban escritos desde hace semanas, y
              la ruta mandaba a Inicio: no había manera de llegar. */}
          <Route path="asistente" element={<EntrenadorPage />} />
          <Route path="entrenador" element={<EntrenadorPage />} />

          {/* Quien administra el club ve la gestión; el resto, sus equipos. */}
          <Route path="equipo-tecnico" element={<StaffSection />} />
          <Route path="equipo-tecnico/:teamId" element={<TeamDetail />} />
          <Route
            path="equipo-tecnico/nuevo-equipo"
            element={
              <RequireClubAdmin>
                <TeamEditor />
              </RequireClubAdmin>
            }
          />
          <Route
            path="equipo-tecnico/:teamId/editar"
            element={
              <RequireClubAdmin>
                <TeamEditor />
              </RequireClubAdmin>
            }
          />
          <Route
            path="equipo-tecnico/club"
            element={
              <RequireClubAdmin>
                <ClubAdminPage />
              </RequireClubAdmin>
            }
          />

          <Route path="ajustes" element={<SettingsPage />} />
          <Route path="ajustes/plan" element={<BillingPage />} />
          <Route path="perfil" element={<ProfilePage />} />

          {/* Direcciones anteriores */}
          {/* Estaba dos veces, literalmente la misma línea repetida. La
              segunda no se alcanzaba nunca. */}
          <Route path="jugadores/*" element={<Navigate to="/app/plantilla" replace />} />
          <Route path="planificaciones/*" element={<Navigate to="/app/entrenamientos" replace />} />
          <Route path="equipos/*" element={<Navigate to="/app/equipo-tecnico" replace />} />
          <Route path="club" element={<Navigate to="/app/equipo-tecnico/club" replace />} />
          <Route path="asistencia" element={<Navigate to="/app/entrenamientos" replace />} />
          <Route path="estadisticas" element={<Navigate to="/app/analiticas" replace />} />
          <Route path="configuracion" element={<Navigate to="/app/ajustes" replace />} />
          <Route path="mensajes/*" element={<Navigate to="/app" replace />} />
          {/* LA PIZARRA SE FUE DEL PRODUCTO, pero sus direcciones siguen
              existiendo en marcadores, en enlaces de hace meses y en el
              índice de Google. Sin esto caían en el 404, que para una
              pantalla retirada es la respuesta equivocada: no es que no
              exista nada, es que eso ahora se hace en otro sitio. */}
          <Route path="pizarra/*" element={<Navigate to="/app/ejercicios" replace />} />
          <Route path="jugadas/*" element={<Navigate to="/app/ejercicios" replace />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
