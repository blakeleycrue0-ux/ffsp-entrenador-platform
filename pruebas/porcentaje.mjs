/**
 * UNA FALTA JUSTIFICADA ES UNA FALTA.
 * ---------------------------------------------------------------------------
 * Ir a un entrenamiento y faltar al otro, aunque sea con aviso, es un 50 %.
 * Antes las justificadas quedaban fuera de la cuenta y salía un 100 %.
 *
 *   npm run build && npm run preview
 *   node pruebas/porcentaje.mjs
 */
import { chromium } from 'playwright';
import { mock, PLAYERS, SESSIONS, USER } from './mock.mjs';

const BASE = process.env.URL ?? 'http://localhost:4173';
let fallos = 0;
const comprueba = (nombre, bien, detalle) => {
  console.log(`    ${bien ? '✓' : '✗'} ${nombre}${detalle ? `  (${detalle})` : ''}`);
  if (!bien) fallos++;
};

const lista = (id, date, primera) => ({
  id, session_id: id, team_id: 't1', date, saved_at: `${date}T20:00:00Z`,
  marks: Object.fromEntries(PLAYERS.map((p, i) => [p.id, { mark: i === 0 ? primera : 'presente' }])),
});

const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM ?? undefined });
const ctx = await navegador.newContext({ viewport: { width: 393, height: 852 } });
const page = await ctx.newPage();
await mock(page, {
  sessions: [{ ...SESSIONS[0], id: 'a', date: '2026-09-01' }, { ...SESSIONS[0], id: 'b', date: '2026-09-03' }],
  attendance: [lista('a', '2026-09-01', 'presente'), lista('b', '2026-09-03', 'justificada')],
});
await page.addInitScript((u) => sessionStorage.setItem('p360.desbloqueado', u), USER);

console.log('\n  un entrenamiento sí y otro justificado\n');
await page.goto(`${BASE}/app/plantilla/${PLAYERS[0].id}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const ficha = await page.locator('main').innerText();
comprueba('la ficha dice 50 %', /\b50\s?%/.test(ficha), ficha.match(/\d+\s?%/)?.[0]);
comprueba('y dice que fue justificada', /Justificada/.test(ficha));

await page.goto(`${BASE}/app/analiticas`, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
await page.getByRole('tab', { name: 'Asistencia' }).click();
await page.waitForTimeout(300);
const datos = await page.locator('main').innerText();
comprueba('en analíticas sale 1 de 2', /1 de 2 sin venir/i.test(datos), datos.match(/\d+ de \d+ sin venir/)?.[0]);

await navegador.close();
if (fallos) { console.log(`\n  ✗ ${fallos} mal\n`); process.exit(1); }
console.log('\n  El porcentaje dice a cuántos fue.\n');
