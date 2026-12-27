/**
 * El asistente, hablando.
 *
 * Se toca la esfera y saluda por el nombre; a partir de ahí se habla o se
 * escribe. Puede abrir pantallas y proponer un entrenamiento, que sólo se
 * guarda si se le dice que sí.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUp, Mic, Square } from 'lucide-react';
import { Button, EmptyState, Input, PageHeader, Select } from '@/components/ui';
import { Esfera, useAsistenteListo } from '@/components/layout/EsferaIA';
import { useClub } from '@/store/store';
import { visibleTeams } from '@/store/selectors';
import { pregunta, type Turno } from '@/services/entrenador';
import { leerOrden, type Propuesta } from '@/services/ordenes';
import { callar, decir, escuchar, prepararAudio, puedeEscuchar } from '@/services/voz';
import { useAnchura } from '@/components/layout/AppShell';
import { longDate } from '@/lib/utils';

function saludo(nombre: string | undefined, hora = new Date().getHours()) {
  const tramo = hora < 6 || hora >= 21 ? 'Buenas noches' : hora < 13 ? 'Buenos días' : 'Buenas tardes';
  /* Sin nombre guardado llega el correo, y eso no se dice en voz alta. */
  const pila = nombre && !nombre.includes('@') && nombre !== 'Sin nombre' ? nombre.trim().split(/\s+/)[0] : '';
  return `${tramo}${pila ? `, ${pila}` : ''}. ¿Quieres que te ayude con algo? Podemos preparar el próximo entrenamiento.`;
}

/* Sin `\b`: para JavaScript la «í» no es letra y «sí, apúntalo» no casaba. */
const SI = /^\s*(sí|si|vale|claro|dale|venga|ok|de acuerdo|apúntalo|guárdalo|hazlo)(?=$|[\s,.!])/i;
const NO = /^\s*(no|cancela|déjalo|olvídalo)(?=$|[\s,.!])/i;

export default function EntrenadorPage() {
  useAnchura('tabla');
  const { data, teamId, setTeamId, actions } = useClub();
  const equipos = visibleTeams(data);
  const ir = useNavigate();
  const listo = useAsistenteListo();

  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [dicho, setDicho] = useState('');
  const [suyo, setSuyo] = useState('');
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [fase, setFase] = useState<'quieto' | 'escuchando' | 'pensando' | 'hablando'>('quieto');
  const [texto, setTexto] = useState('');
  const [fallo, setFallo] = useState<string | null>(null);
  const [creado, setCreado] = useState<string | null>(null);
  const parar = useRef<(() => void) | null>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; parar.current?.(); callar(); };
  }, []);
  useEffect(() => { setTurnos([]); setPropuesta(null); setFallo(null); }, [teamId]);

  const hablar = useCallback(async (frase: string) => {
    setDicho(frase);
    setFase('hablando');
    await decir(frase);
    if (vivo.current) setFase((f) => (f === 'hablando' ? 'quieto' : f));
  }, []);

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
      await hablar(respuesta || 'Vale.');
      if (vivo.current && orden?.tipo === 'abrir') ir(orden.ruta);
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
    /* El primer toque saluda; los siguientes escuchan. */
    if (!dicho) { void hablar(saludo(data.profile?.name)); return; }
    if (!puedeEscuchar()) { setFallo('Este navegador no me deja escucharte. Escríbeme abajo.'); return; }
    setFase('escuchando');
    parar.current = escuchar(
      (frase) => void enviarAhora.current(frase),
      (motivo) => {
        setFase((f) => (f === 'escuchando' ? 'quieto' : f));
        if (motivo) setFallo(motivo);
      },
    );
  };

  if (equipos.length === 0) {
    return (
      <>
        <PageHeader title="Asistente" />
        <EmptyState
          title="Primero un equipo"
          description="El asistente habla de un equipo concreto: su plantilla, sus entrenamientos y sus partidos."
          action={<Link to="/app/equipo-tecnico"><Button>Crear un equipo</Button></Link>}
        />
      </>
    );
  }

  const indicacion = fase === 'escuchando' ? 'Te escucho…'
    : fase === 'pensando' ? 'Un momento…'
      : fase === 'hablando' ? 'Toca para callarme'
        : !dicho ? 'Toca la esfera para empezar' : 'Toca y habla';

  return (
    <>
      <PageHeader
        title="Asistente"
        actions={equipos.length > 1 ? (
          <Select value={teamId ?? ''} onChange={(e) => setTeamId(e.target.value)} aria-label="Equipo">
            {equipos.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        ) : undefined}
      />

      <div className="mx-auto flex max-w-xl flex-col items-center text-center">
        <button type="button" onClick={tocar} aria-label={indicacion} className="mt-2 rounded-full p-2">
          <Esfera pensando={fase !== 'quieto'} className="h-40 w-40" />
        </button>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-500" role="status">
          {fase === 'escuchando' ? <Square size={13} /> : <Mic size={13} />} {indicacion}
        </p>

        <div className="mt-5 min-h-[4rem] w-full" aria-live="polite">
          {suyo && <p className="text-sm text-ink-500">{suyo}</p>}
          {dicho && <p className="mt-2 text-lg leading-relaxed text-ink-900">{dicho}</p>}
          {fallo && <p className="mt-3 text-base leading-relaxed text-warn" role="alert">{fallo}</p>}
        </div>

        {propuesta && (
          <div className="mt-4 w-full rounded-3xl bg-panel p-5 text-left">
            <p className="text-base font-semibold text-ink-900">{propuesta.titulo}</p>
            <p className="mt-0.5 text-sm text-ink-500">{longDate(propuesta.fecha)} · {propuesta.hora} · {propuesta.minutos} min</p>
            <ul className="mt-3 space-y-1 text-sm text-ink-700">
              {propuesta.bloques.map((b, i) => <li key={i}>{b.minutos} min · {b.titulo}</li>)}
            </ul>
            <div className="mt-4 flex gap-2">
              <Button onClick={() => void guardarEntreno(propuesta)}>Sí, apúntalo</Button>
              <Button variant="secondary" onClick={() => setPropuesta(null)}>No</Button>
            </div>
          </div>
        )}
        {creado && (
          <Link to={`/app/entrenamientos/${creado}`} className="mt-4 text-sm font-medium text-ink-900 underline underline-offset-2">
            Ver el entrenamiento
          </Link>
        )}

        <form className="mt-6 flex w-full items-center gap-2" onSubmit={(e) => { e.preventDefault(); prepararAudio(); void enviar(texto); }}>
          <Input
            value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder="O escríbelo aquí…" aria-label="Tu pregunta"
            className="h-12 flex-1 rounded-full px-5"
          />
          <Button type="submit" aria-label="Enviar" loading={fase === 'pensando'} disabled={!texto.trim()} icon={<ArrowUp size={18} />} />
        </form>

        <p className="mt-4 text-xs leading-relaxed text-ink-500">
          Para contestar usa servicios de fuera (Google o Anthropic, y ElevenLabs para la voz) con
          nombres de pila, dorsales y asistencia. No envía teléfonos, tutores, fechas de nacimiento ni
          nada médico. No da consejo médico.
        </p>
      </div>
    </>
  );
}
