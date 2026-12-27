/**
 * LAS TRES VISTAS DE «DATOS» Y LA DESCARGA.
 *
 *   npm run build && npm run preview
 *   node pruebas/analiticas.mjs
 */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { mock, MATCHES, PLAYERS, CLUB_ROW, USER } from './mock.mjs';

const BASE = process.env.URL ?? 'http://localhost:4173';
let fallos = 0;
const comprueba = (nombre, bien, detalle) => {
  console.log(`    ${bien ? '✓' : '✗'} ${nombre}${detalle ? `  (${detalle})` : ''}`);
  if (!bien) fallos++;
};
const jugado = (id, own, rival) => ({ ...MATCHES[0], id, date: '2026-10-0' + own, status: 'jugado', result_own: own, result_rival: rival });
const players = PLAYERS.map((p, i) => (i === 0 ? { ...p, name: '=HACK()' } : p));

const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM ?? undefined });
const ctx = await navegador.newContext({ viewport: { width: 393, height: 852 }, acceptDownloads: true });
const page = await ctx.newPage();
await mock(page, {
  players, matches: [jugado('g', 3, 1), jugado('p', 1, 2)],
  club: { ...CLUB_ROW, clubs: { ...CLUB_ROW.clubs, sport: 'futbol' } },
});
await page.addInitScript((u) => sessionStorage.setItem('p360.desbloqueado', u), USER);
await page.goto(`${BASE}/app/analiticas`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const main = page.locator('main');

const resumen = await main.innerText();
comprueba('cuenta ganados y perdidos', /1 G · 0 E · 1 P/.test(resumen));
comprueba('suma los goles', /4\s*\n[\s\S]{0,20}3 en contra/.test(resumen));
comprueba('compara los equipos', /Juvenil B/.test(resumen));
comprueba('sin desplazamiento lateral', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/resumen.png`, fullPage: true });

await page.getByRole('tab', { name: 'Jugadoras' }).click();
await page.waitForTimeout(300);
comprueba('salen todas en la tabla', (await main.locator('tbody tr').count()) === 16, `${await main.locator('tbody tr').count()}`);
await main.getByRole('button', { name: /^jugadora$/i }).click();
const primera = await main.locator('tbody tr td').first().innerText();
comprueba('se ordena por nombre', primera.startsWith('='), primera);
if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/tabla.png` });

const [descarga] = await Promise.all([page.waitForEvent('download'), main.getByRole('button', { name: 'Excel' }).click()]);
const csv = readFileSync(await descarga.path(), 'utf8');
comprueba('descarga una fila por jugadora', csv.trim().split('\r\n').length === 17);
comprueba('un nombre no puede colar una fórmula', csv.includes(`"'=HACK()"`));

await navegador.close();
if (fallos) { console.log(`\n  ✗ ${fallos} mal\n`); process.exit(1); }
console.log('\n  Las analíticas cuadran.\n');
