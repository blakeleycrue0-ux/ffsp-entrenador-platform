/**
 * La esfera del asistente, flotando encima de la barra del móvil.
 *
 * Se ofrece a todo el mundo cuando el servidor puede contestar. Si aún no
 * puede, sólo a quien administra el club, que es quien puede activarlo, y la
 * pantalla a la que lleva se lo dice.
 */

import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useClub } from '@/store/store';
import { isClubAdmin } from '@/store/selectors';
import { asistenteConfigurado } from '@/services/entrenador';
import { ASISTENTE } from './navigation';
import { cn } from '@/lib/utils';

export function useAsistenteListo() {
  const [listo, setListo] = useState<boolean | null>(null);
  useEffect(() => { void asistenteConfigurado().then(setListo); }, []);
  return listo;
}

export function Esfera({ className, pensando }: { className?: string; pensando?: boolean }) {
  return <span aria-hidden className={cn('esfera block', pensando && 'esfera-pensando', className)} />;
}

export function EsferaFlotante() {
  const { data } = useClub();
  const { pathname } = useLocation();
  const listo = useAsistenteListo();
  /* Sólo en las portadas de sección: en una ficha o un formulario taparía lo
     que se está haciendo. */
  const enPortada = ['/app', '/app/calendario', '/app/plantilla', '/app/ejercicios', '/app/analiticas'].includes(pathname);
  if (!enPortada || listo === null || (!listo && !isClubAdmin(data))) return null;

  return (
    <Link
      to={ASISTENTE.to}
      aria-label="Abrir el asistente"
      className="pointer-events-auto absolute bottom-full right-4 mb-1 grid h-14 w-14 place-items-center rounded-full"
    >
      <Esfera className="h-12 w-12" />
    </Link>
  );
}
