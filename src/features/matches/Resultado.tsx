/**
 * El resultado y lo que hizo cada una. El marcador se guarda en el partido y lo
 * demás en su línea de la convocatoria, así que no hace falta tabla nueva.
 */

import { useState } from 'react';
import { useClub } from '@/store/store';
import { Avatar, Button, Input, Panel } from '@/components/ui';
import { useToast } from '@/components/ui/Toast';
import { humanError } from '@/services/supabase';
import { useDeporte } from '@/services/useDeporte';
import { tanteo } from '@/store/partidos';
import type { Callup, CallupEntry, Match, Player } from '@/types';

type Cifra = 'minutes' | 'goals' | 'assists' | 'yellow' | 'red';

const entero = (v: string): number => Math.max(0, Math.round(Number(v) || 0));

export function Resultado({ match, callup, squad }: { match: Match; callup: Callup | null; squad: Player[] }) {
  const { actions } = useClub();
  const toast = useToast();
  const { tantos, tarjetas } = tanteo(useDeporte().code);
  const [own, setOwn] = useState(match.result ? String(match.result.own) : '');
  const [rival, setRival] = useState(match.result ? String(match.result.rival) : '');
  const [lineas, setLineas] = useState<CallupEntry[]>(callup?.entries ?? []);
  const [guardando, setGuardando] = useState(false);

  const convocadas = squad.filter((p) => lineas.some((e) => e.playerId === p.id && e.selected));

  const columnas: [Cifra, string][] = [
    ['minutes', 'Min.'], ['goals', tantos], ['assists', 'Asist.'],
    ...(tarjetas ? [['yellow', 'Amar.'], ['red', 'Rojas']] as [Cifra, string][] : []),
  ];

  const poner = (playerId: string, k: Cifra, v: string) =>
    setLineas((ls) => ls.map((e) => (e.playerId === playerId
      ? { ...e, [k]: v === '' ? undefined : entero(v) }
      : e)));

  const guardar = async () => {
    if (own.trim() === '' || rival.trim() === '') {
      toast.error('Falta el marcador', 'Escribe los dos resultados.');
      return;
    }
    setGuardando(true);
    try {
      await actions.saveMatch({ ...match, status: 'jugado', result: { own: entero(own), rival: entero(rival) } });
      if (callup) await actions.saveCallup({ ...callup, entries: lineas });
      toast.success('Resultado guardado', 'Ya cuenta en las analíticas.');
    } catch (e) {
      toast.error('No hemos podido guardar el resultado', humanError(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <h2 className="text-base font-semibold">Marcador</h2>
        <div className="mt-4 flex items-end gap-3">
          {([['Nosotros', own, setOwn], [match.opponent, rival, setRival]] as const).map(([nombre, valor, poneren]) => (
            <label key={nombre} className="min-w-0 flex-1">
              <span className="label block truncate">{nombre}</span>
              <Input
                inputMode="numeric" value={valor} onChange={(e) => poneren(e.target.value)}
                aria-label={`${tantos} de ${nombre}`} className="h-14 text-center text-2xl"
              />
            </label>
          ))}
        </div>
      </Panel>

      <Panel className="overflow-hidden">
        <div className="border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-base font-semibold">Lo que hizo cada una</h2>
          <p className="mt-0.5 text-sm text-muted">
            {convocadas.length === 0
              ? 'Marca las convocadas en la pestaña «Convocatoria» y aparecerán aquí.'
              : 'Opcional. Deja en blanco lo que no quieras apuntar.'}
          </p>
        </div>
        <ul className="divide-y divide-line">
          {convocadas.map((p) => {
            const e = lineas.find((x) => x.playerId === p.id)!;
            return (
              <li key={p.id} className="px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <Avatar name={p.name} size={30} badge={p.number} />
                  <span className="truncate text-sm font-medium text-ink-900">{p.shortName}</span>
                </div>
                <div className="mt-2 flex gap-2">
                  {columnas.map(([k, nombre]) => (
                    <label key={k} className="min-w-0 flex-1">
                      <span className="block truncate text-center text-2xs text-ink-500">{nombre}</span>
                      <Input
                        inputMode="numeric" value={e[k] ?? ''} onChange={(ev) => poner(p.id, k, ev.target.value)}
                        aria-label={`${nombre} de ${p.shortName}`} className="px-1 text-center"
                      />
                    </label>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Button block size="lg" loading={guardando} onClick={() => void guardar()}>
        Guardar resultado
      </Button>
    </div>
  );
}
