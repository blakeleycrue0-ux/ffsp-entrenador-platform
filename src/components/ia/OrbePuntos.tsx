/**
 * La bola del asistente: una esfera de puntos que se deforma despacio y se
 * agita cuando escucha o habla. Va en un canvas, sin librerías.
 */

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export type Animo = 'quieto' | 'escuchando' | 'pensando' | 'hablando';

/* Cuánto se deforma y lo deprisa que va en cada momento. */
const RITMO: Record<Animo, [number, number]> = {
  quieto: [0.09, 0.55], escuchando: [0.16, 1.3], pensando: [0.07, 2.4], hablando: [0.22, 1.8],
};

export function OrbePuntos({ animo = 'quieto', filas = 46, className }: {
  animo?: Animo; filas?: number; className?: string;
}) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const meta = useRef(animo);
  meta.current = animo;

  useEffect(() => {
    const c = lienzo.current;
    const g = c?.getContext('2d');
    if (!c || !g) return undefined;
    const quieta = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let [amp, vel] = RITMO[meta.current];
    let t = 0;
    let antes = 0;
    let cuadro = 0;
    const columnas = Math.round(filas * 1.6);

    const pinta = (ahora: number) => {
      const paso = antes ? Math.min(0.05, (ahora - antes) / 1000) : 0;
      antes = ahora;
      /* Se acerca al ritmo nuevo poco a poco, para que no dé saltos. */
      const [a, v] = RITMO[meta.current];
      amp += (a - amp) * 0.06;
      vel += (v - vel) * 0.06;
      t += paso * vel;

      const lado = c.clientWidth;
      const escala = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(lado * escala)) c.width = c.height = Math.round(lado * escala);
      g.setTransform(escala, 0, 0, escala, 0, 0);
      g.clearRect(0, 0, lado, lado);
      g.globalCompositeOperation = 'lighter';

      const medio = lado / 2;
      const radio = lado * 0.34;
      const giro = t * 0.35;
      const punto = Math.max(1.1, lado / 150);

      for (let i = 1; i < filas; i++) {
        const lat = (i / filas) * Math.PI;
        for (let j = 0; j < columnas; j++) {
          const lon = (j / columnas) * Math.PI * 2;
          let x = Math.sin(lat) * Math.cos(lon);
          let y = Math.cos(lat);
          let z = Math.sin(lat) * Math.sin(lon);
          /* Tres ondas cruzadas: bultos que se mueven sin repetirse a la vista. */
          const onda = Math.sin(x * 2.6 + t * 1.3) * Math.cos(y * 3.1 - t)
            + Math.sin(z * 3.4 + y * 2.2 + t * 0.8)
            + 0.5 * Math.sin((x + z) * 5.2 - t * 1.7);
          const r = radio * (1 + amp * onda);
          const rx = x * Math.cos(giro) - z * Math.sin(giro);
          const rz = x * Math.sin(giro) + z * Math.cos(giro);
          x = rx; z = rz;
          const ry = y * 0.94 - z * 0.34;
          z = y * 0.34 + z * 0.94; y = ry;
          const fondo = (z + 1) / 2;
          const mezcla = Math.min(1, Math.max(0, (y * -1 + 0.35) * 0.9 + onda * 0.12));
          /* De azul arriba a violeta abajo. */
          const rojo = Math.round(70 + 120 * (1 - mezcla));
          const verde = Math.round(125 + 90 * mezcla);
          g.fillStyle = `rgba(${rojo},${verde},255,${Math.min(1, 0.3 + fondo * 0.8) * (0.25 + 0.75 * Math.sin(lat))})`;
          const tam = punto * (0.55 + fondo * 0.8);
          g.fillRect(medio + x * r - tam / 2, medio + y * r - tam / 2, tam, tam);
        }
      }
      if (!quieta) cuadro = requestAnimationFrame(pinta);
    };
    cuadro = requestAnimationFrame(pinta);
    return () => cancelAnimationFrame(cuadro);
  }, [filas]);

  return <canvas ref={lienzo} aria-hidden className={cn('orbe block aspect-square', className)} />;
}
