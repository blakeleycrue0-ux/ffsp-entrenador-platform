/**
 * Las cuentas de los partidos, sacadas de lo que se apunta: el resultado en el
 * partido y lo de cada jugadora en su convocatoria. Nada se estima.
 */

import type { ClubData } from '@/types';

/** Deportes en los que un tanto se llama «gol» y hay tarjetas. */
const DE_GOLES = ['futbol', 'futbol-sala', 'balonmano', 'waterpolo'];
const CON_TARJETAS = ['futbol', 'futbol-sala', 'balonmano'];

export const tanteo = (deporte: string) => ({
  tantos: DE_GOLES.includes(deporte) ? 'Goles' : 'Puntos',
  tarjetas: CON_TARJETAS.includes(deporte),
});

export interface Balance {
  jugados: number;
  ganados: number;
  empatados: number;
  perdidos: number;
  aFavor: number;
  enContra: number;
  /** Los últimos cinco, del más antiguo al más reciente. */
  ultimos: ('G' | 'E' | 'P')[];
}

export function balanceDe(data: ClubData, teamId: string): Balance {
  const jugados = data.matches
    .filter((m) => m.teamId === teamId && m.status === 'jugado' && m.result)
    .sort((a, b) => a.date.localeCompare(b.date));
  const signos = jugados.map((m) => {
    const { own, rival } = m.result!;
    return own > rival ? 'G' as const : own < rival ? 'P' as const : 'E' as const;
  });
  return {
    jugados: jugados.length,
    ganados: signos.filter((s) => s === 'G').length,
    empatados: signos.filter((s) => s === 'E').length,
    perdidos: signos.filter((s) => s === 'P').length,
    aFavor: jugados.reduce((n, m) => n + m.result!.own, 0),
    enContra: jugados.reduce((n, m) => n + m.result!.rival, 0),
    ultimos: signos.slice(-5),
  };
}

export interface EnPartidos {
  convocatorias: number;
  /** Partidos ya jugados a los que fue convocada. */
  partidos: number;
  minutos: number;
  tantos: number;
  asistencias: number;
  amarillas: number;
  rojas: number;
}

export function enPartidos(data: ClubData, playerId: string): EnPartidos {
  const t: EnPartidos = {
    convocatorias: 0, partidos: 0, minutos: 0, tantos: 0, asistencias: 0, amarillas: 0, rojas: 0,
  };
  for (const c of data.callups) {
    const e = c.entries.find((x) => x.playerId === playerId);
    if (!e?.selected) continue;
    t.convocatorias += 1;
    if (data.matches.find((m) => m.id === c.matchId)?.status !== 'jugado') continue;
    /* Quien avisó de que no podía no jugó, aunque siguiera en la lista. */
    if (e.response === 'rechazada') continue;
    t.partidos += 1;
    t.minutos += e.minutes ?? 0;
    t.tantos += e.goals ?? 0;
    t.asistencias += e.assists ?? 0;
    t.amarillas += e.yellow ?? 0;
    t.rojas += e.red ?? 0;
  }
  return t;
}
