/**
 * El asistente a pantalla completa, siempre sobre fondo oscuro.
 *
 * Saluda al abrirse. Los navegadores no dejan sonar nada hasta que se toca la
 * página, así que si lo bloquean se dice y suena al primer toque. Puede abrir
 * pantallas y proponer un entrenamiento, que sólo se guarda si se dice que sí.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUp, Mic, Square, X } from 'lucide-react';
import { OrbePuntos, type Animo } from './OrbePuntos';
import { useAsistenteListo } from '@/components/layout/EsferaIA';
import { useClub } from '@/store/store';
import { visibleTeams } from '@/store/selectors';
import { pregunta, type Turno } from '@/services/entrenador';
import { leerOrden, type Propuesta } from '@/services/ordenes';
import { callar, decir, escuchar, microfonoPermitido, prepararAudio, puedeEscuchar } from '@/services/voz';
import { cn, longDate } from '@/lib/utils';

function tramo(hora = new Date().getHours()) {
  return hora < 6 || hora >= 21 ? 'Buenas noches' : hora < 13 ? 'Buenos días' : 'Buenas tardes';
}
/* Sin nombre guardado llega el correo, y eso no se dice en voz alta. */
const dePila = (nombre?: string) =>
  nombre && !nombre.includes('@') && nombre !== 'Sin nombre' ? nombre.trim().split(/\s+/)[0] : '';

/* Sin `\b`: para JavaScript la «í» no es letra y «sí, apúntalo» no casaba. */
const SI = /^\s*(sí|si|vale|claro|dale|venga|ok|de acuerdo|apúntalo|guárdalo|hazlo)(?=$|[\s,.!])/i;
const NO = /^\s*(no|cancela|déjalo|olvídalo)(?=$|[\s,.!])/i;

export function Asistente({ alCerrar }: { alCerrar: () => void }) {
  const { data, teamId, setTeamId, actions } = useClub();
  const equipos = visibleTeams(data);
  const ir = useNavigate();
  const listo = useAsistenteListo();
  const nombre = dePila(data.profile?.name);
  const hola = `${tramo()}${nombre ? `, ${nombre}` : ''}.`;
  const saludo = `${hola} ¿Quieres que te ayude con algo? Podemos preparar el próximo entrenamiento.`;

  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [dicho, setDicho] = useState('');
  const [suyo, setSuyo] = useState('');
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [fase, setFase] = useState<Animo>('quieto');
  const [texto, setTexto] = useState('');
  const [fallo, setFallo] = useState<string | null>(null);
  const [creado, setCreado] = useState<string | null>(null);
  /** El navegador no ha dejado sonar el saludo. */
  const [mudo, setMudo] = useState(false);
  const parar = useRef<(() => void) | null>(null);
  const vivo = useRef(true);

  useEffect(() => { setTurnos([]); setPropuesta(null); setFallo(null); }, [teamId]);

  const hablar = useCallback(async (frase: string) => {
    setDicho(frase);
    setFase('hablando');
    const sono = await decir(frase);
    if (!vivo.current) return false;
    setFase((f) => (f === 'hablando' ? 'quieto' : f));
    return sono;
  }, []);

  const oir = () => {
    if (!puedeEscuchar()) { setFallo('Este navegador no me deja escucharte. Escríbeme abajo.'); return; }
    setFallo(null);
    setFase('escuchando');
    parar.current = escuchar(
      (frase) => void enviarAhora.current(frase),
      (motivo) => {
        setFase((f) => (f === 'escuchando' ? 'quieto' : f));
        if (motivo) setFallo(motivo);
      },
    );
  };

  /** Si ya dio permiso al micrófono, tras hablar se pone a escuchar solo. */
  const seguirEscuchando = async () => {
    if (puedeEscuchar() && await microfonoPermitido() && vivo.current) oir();
  };

  const saludar = async () => {
    const sono = await hablar(saludo);
    if (!vivo.current) return;
    setMudo(!sono);
    if (sono) void seguirEscuchando();
  };

  /* Saluda nada más abrirse, sin tocar nada. */
  const saludado = useRef(false);
  useEffect(() => {
    vivo.current = true;
    if (!saludado.current) { saludado.current = true; void saludar(); }
    return () => { vivo.current = false; parar.current?.(); callar(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const guardarEntreno = async (p: Propuesta) => {
    setPropuesta(null);
    setFase('pensando');
    try {
      const s = await actions.saveSession({
        id: '', teamId: teamId!, title: p.titulo, date: p.fecha, start: p.hora, duration: p.minutos,
        venue: equipos.find((t) => t.id === teamId)?.venue ?? '', objective: p.objetivo,
        expectedPlayers: data.players.filter((j) => j.teamId === teamId).length, material: [],
        blocks: p.bloques.map((b) => ({ id: crypto.randomUUID(), title: b.titulo, duration: b.minutos, tags: [] })),
        status: 'planificado', generatedByAI: true,
      });
      setCreado(s.id);
      await hablar('Hecho. Lo he apuntado en el calendario.');
    } catch {
      setFase('quieto');
      setFallo('No he podido guardar el entrenamiento.');
    }
  };

  const enviar = async (frase: string) => {
    const limpio = frase.trim();
    if (!limpio || !teamId) return;
    callar();
    setMudo(false);
    setSuyo(limpio);
    setTexto('');
    setFallo(null);
    setCreado(null);
    /* Si hay una propuesta esperando, un «sí» o un «no» la contesta. */
    if (propuesta && SI.test(limpio)) { await guardarEntreno(propuesta); return; }
    if (propuesta && NO.test(limpio)) { setPropuesta(null); await hablar('Vale, no lo apunto.'); return; }
    if (listo !== true) {
      await hablar('Todavía no puedo contestar preguntas: falta poner la clave en el servidor.');
      return;
    }

    const conmigo: Turno[] = [...turnos, { role: 'user', content: limpio }];
    setFase('pensando');
    try {
      const r = await pregunta(teamId, conmigo);
      if (!vivo.current) return;
      const { texto: respuesta, orden } = leerOrden(r.texto);
      setTurnos([...conmigo, { role: 'assistant', content: r.texto }]);
      setPropuesta(orden?.tipo === 'entreno' ? orden.entreno : null);
      const sono = await hablar(respuesta || 'Vale.');
      if (!vivo.current) return;
      if (orden?.tipo === 'abrir') { alCerrar(); ir(orden.ruta); return; }
      if (sono) void seguirEscuchando();
    } catch (e) {
      setFase('quieto');
      setFallo(e instanceof Error ? e.message : 'No ha podido contestar.');
    }
  };

  /* Siempre la última versión, para que lo que se oiga vea la propuesta. */
  const enviarAhora = useRef(enviar);
  enviarAhora.current = enviar;

  const tocar = () => {
    if (fase === 'escuchando') { parar.current?.(); return; }
    prepararAudio();
    setFallo(null);
    if (fase === 'hablando') { callar(); setFase('quieto'); return; }
    if (fase === 'pensando') return;
    oir();
  };

  /* El primer toque en cualquier sitio de la pantalla, si el saludo no sonó. */
  const primerToque = (e: React.PointerEvent) => {
    if (!mudo || (e.target as HTMLElement).closest('button, a, input, select')) return;
    setMudo(false);
    prepararAudio();
    void saludar();
  };

  const indicacion = mudo ? 'Toca para oírme'
    : fase === 'escuchando' ? 'Te escucho…'
      : fase === 'pensando' ? 'Un momento…'
        : fase === 'hablando' ? 'Toca la bola para callarme' : 'Toca la bola y habla';

  return (
    <div
      role="dialog" aria-label="Asistente" onPointerDown={primerToque}
      className="escena-ia fixed inset-0 z-hoja flex flex-col overflow-y-auto text-white"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <button type="button" onClick={alCerrar} aria-label="Cerrar el asistente" className="grid h-11 w-11 place-items-center rounded-full bg-white/10">
          <X size={20} />
        </button>
        {equipos.length > 1 && (
          <select
            value={teamId ?? ''} onChange={(e) => setTeamId(e.target.value)} aria-label="Equipo"
            className="h-11 max-w-[60%] rounded-full bg-white/10 px-4 text-sm text-white [&>option]:text-black"
          >
            {equipos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-4 text-center">
        <button
          type="button" aria-label={indicacion} className="shrink-0 rounded-full"
          onClick={() => { if (mudo) { setMudo(false); prepararAudio(); void saludar(); } else tocar(); }}
        >
          <OrbePuntos animo={fase} className="h-[min(19rem,72vw,38vh)] w-[min(19rem,72vw,38vh)]" />
        </button>

        <p className="mt-2 text-base text-white/60">{suyo || hola}</p>
        <div className="mt-2 w-full" aria-live="polite">
          {suyo && dicho ? (
            <p className="text-xl leading-relaxed text-white">{dicho}</p>
          ) : (
            <p className="text-3xl font-semibold leading-tight text-white sm:text-4xl">¿En qué te ayudo<br />hoy?</p>
          )}
          {fallo && <p className="mt-3 text-base text-amber-200" role="alert">{fallo}</p>}
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-sm text-white/60" role="status">
          {fase === 'escuchando' ? <Square size={13} /> : <Mic size={13} />} {indicacion}
        </p>

        {propuesta && (
          <div className="mt-4 w-full rounded-3xl bg-white/10 p-5 text-left">
            <p className="text-base font-semibold">{propuesta.titulo}</p>
            <p className="mt-0.5 text-sm text-white/60">{longDate(propuesta.fecha)} · {propuesta.hora} · {propuesta.minutos} min</p>
            <ul className="mt-3 space-y-1 text-sm text-white/85">
              {propuesta.bloques.map((b, i) => <li key={i}>{b.minutos} min · {b.titulo}</li>)}
            </ul>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => void guardarEntreno(propuesta)} className="h-11 rounded-full bg-white px-5 text-sm font-semibold text-black">Sí, apúntalo</button>
              <button type="button" onClick={() => setPropuesta(null)} className="h-11 rounded-full bg-white/10 px-5 text-sm">No</button>
            </div>
          </div>
        )}
        {creado && (
          <Link to={`/app/entrenamientos/${creado}`} onClick={alCerrar} className="mt-4 text-sm font-medium underline underline-offset-2">
            Ver el entrenamiento
          </Link>
        )}
        {listo === false && (
          <p className="mt-4 text-sm text-white/60">Todavía no puedo contestar preguntas: falta la llave de Gemini en el servidor.</p>
        )}
      </div>

      <div className="mx-auto w-full max-w-xl px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <form
          className="flex items-center gap-2 rounded-full border border-white/25 bg-white/10 p-1.5 pl-5"
          onSubmit={(e) => { e.preventDefault(); prepararAudio(); void enviar(texto); }}
        >
          <input
            value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder="Pregunta lo que quieras…" aria-label="Tu pregunta"
            className="h-11 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/60"
          />
          <button
            type={texto.trim() ? 'submit' : 'button'}
            onClick={texto.trim() ? undefined : tocar}
            aria-label={texto.trim() ? 'Enviar' : 'Hablar'}
            className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full', texto.trim() ? 'bg-white text-black' : 'bg-white/15 text-white')}
          >
            {texto.trim() ? <ArrowUp size={18} /> : <Mic size={18} />}
          </button>
        </form>
        <p className="mt-2 text-center text-[11px] leading-snug text-white/50">
          Usa Google o Anthropic y ElevenLabs con nombres de pila, dorsales y asistencia. No da consejo médico.
        </p>
      </div>
    </div>
  );
}
