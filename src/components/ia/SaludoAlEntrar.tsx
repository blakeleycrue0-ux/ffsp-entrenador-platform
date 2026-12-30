/**
 * Al entrar en la aplicación, el asistente sale y saluda. Una vez por sesión
 * del navegador, sólo en Inicio, y se cierra con la X.
 */

import { Suspense, lazy, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAsistenteListo } from '@/components/layout/EsferaIA';
import { useClub } from '@/store/store';
import { isClubAdmin } from '@/store/selectors';

const Asistente = lazy(() => import('./Asistente').then((m) => ({ default: m.Asistente })));
const CLAVE = 'p360.saludado';

const yaSaludado = () => {
  try { return sessionStorage.getItem(CLAVE) === '1'; } catch { return true; }
};

export function SaludoAlEntrar() {
  const { data } = useClub();
  const { pathname } = useLocation();
  const listo = useAsistenteListo();
  const [toca, setToca] = useState(() => pathname === '/app' && !yaSaludado());
  if (!toca || listo === null || (!listo && !isClubAdmin(data))) return null;

  return (
    <Suspense fallback={null}>
      <Asistente alCerrar={() => {
        try { sessionStorage.setItem(CLAVE, '1'); } catch { /* sin almacén, no se recuerda */ }
        setToca(false);
      }} />
    </Suspense>
  );
}
