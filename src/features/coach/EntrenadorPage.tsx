/** `/app/asistente`: el asistente a pantalla completa. */

import { useNavigate } from 'react-router-dom';
import { Asistente } from '@/components/ia/Asistente';

export default function EntrenadorPage() {
  const ir = useNavigate();
  return <Asistente alCerrar={() => ir('/app')} />;
}
