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
import { OrbePuntos } from '@/components/ia/OrbePuntos';

export function useAsistenteListo() {
  const [listo, setListo] = useState<boolean | null>(null);
  useEffect(() => { void asistenteConfigurado().then(setListo); }, []);
  return listo;
}

export function EsferaFlotante({ escritorio }: { escritorio?: boolean }) {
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
      /* Fondo oscuro fijo: los puntos de luz no se ven sobre claro. */
      className={cn(
        'orbe-boton grid h-14 w-14 place-items-center rounded-full',
        escritorio
          ? 'fixed bottom-6 right-6 z-flotante hidden lg:grid print:hidden'
          : 'pointer-events-auto absolute bottom-full right-4 mb-1',
      )}
    >
      <OrbePuntos filas={18} className="h-14 w-14" />
    </Link>
  );
}
