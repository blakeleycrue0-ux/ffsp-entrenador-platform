/**
 * EL ASISTENTE QUE HABLA: saluda por el nombre, propone un entrenamiento y
 * sólo lo guarda si se le dice que sí.
 *
 *   npm run build && npm run preview
 *   node pruebas/voz.mjs
 */
import { chromium } from 'playwright';
import { mock, USER, PERFIL, j } from './mock.mjs';

const BASE = process.env.URL ?? 'http://localhost:4173';
let fallos = 0;
const comprueba = (nombre, bien, detalle) => {
  console.log(`    ${bien ? '✓' : '✗'} ${nombre}${detalle ? `  (${detalle})` : ''}`);
  if (!bien) fallos++;
};

const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM ?? undefined });
const ctx = await navegador.newContext({ viewport: { width: 393, height: 852 } });
const page = await ctx.newPage();
await mock(page, { saluda: true });
await page.route('**/estado-ia', (r) => r.fulfill(j({ listo: true })));
const dichas = [];
await page.route('**/.netlify/functions/voz', (r) => {
  dichas.push(r.request().postDataJSON().texto);
  return r.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
});
await page.route('**/.netlify/functions/entrenador', (r) => r.fulfill(j({
  texto: 'Te propongo una sesión de presión. ¿La apunto?\n[[entreno:{"titulo":"Presión","fecha":"2027-01-12","hora":"18:30","minutos":90,"objetivo":"Presionar","bloques":[{"titulo":"Rondo","minutos":20}]}]]',
  miro: { jugadores: 16, sesiones: 1, partidos: 1 },
})));
const guardadas = [];
await page.route('**/rest/v1/sessions**', (r) => {
  if (r.request().method() !== 'POST') return r.fallback();
  const c = r.request().postDataJSON();
  const fila = { ...(Array.isArray(c) ? c[0] : c), id: 'nueva' };
  guardadas.push(fila);
  return r.fulfill(j(fila));
});
await page.addInitScript((u) => sessionStorage.setItem('p360.desbloqueado', u), USER);
await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

console.log('\n  hablar con el asistente\n');
const pila = PERFIL.full_name.split(' ')[0];
comprueba('sale solo al entrar', await page.getByRole('dialog', { name: 'Asistente' }).count() === 1);
comprueba('y saluda por el nombre sin tocar nada', new RegExp(`Buen\\S+ \\S+, ${pila}\\.`).test(dichas[0] ?? ''), dichas[0]);
if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/escena.png` });
await page.getByRole('button', { name: 'Cerrar el asistente' }).click();
comprueba('se cierra con la X', await page.getByRole('dialog', { name: 'Asistente' }).count() === 0);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(800);
comprueba('no vuelve a salir en la misma sesión', await page.getByRole('dialog', { name: 'Asistente' }).count() === 0);
if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/bola.png` });
await page.getByRole('link', { name: 'Abrir el asistente' }).first().click();
await page.waitForTimeout(900);

await page.getByLabel('Tu pregunta').fill('prepara el próximo entreno');
await page.getByRole('button', { name: 'Enviar' }).click();
await page.waitForTimeout(800);
const main = await page.getByRole('dialog', { name: 'Asistente' }).innerText();
comprueba('enseña la propuesta', /Presión/.test(main) && /20 min · Rondo/.test(main));
comprueba('no lee la orden en voz alta', !dichas.at(-1).includes('[['), dichas.at(-1));
comprueba('todavía no ha guardado nada', guardadas.length === 0);

await page.getByLabel('Tu pregunta').fill('sí, apúntalo');
await page.getByRole('button', { name: 'Enviar' }).click();
await page.waitForTimeout(900);
comprueba('al decir que sí lo guarda', guardadas.length === 1 && guardadas[0].date === '2027-01-12' && guardadas[0].start_time === '18:30',
  JSON.stringify(guardadas[0])?.slice(0, 120));
if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/voz.png` });

await navegador.close();
if (fallos) { console.log(`\n  ✗ ${fallos} mal\n`); process.exit(1); }
console.log('\n  Saluda, propone y pregunta antes de guardar.\n');
