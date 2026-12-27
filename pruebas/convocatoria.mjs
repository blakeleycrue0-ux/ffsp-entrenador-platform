/**
 * CONVOCAR, APUNTAR QUIÉN VA Y GUARDAR EL RESULTADO.
 * ---------------------------------------------------------------------------
 * Antes no había forma de decir quién confirmaba (todo «pendiente» siempre),
 * ni de poner el resultado, y los goles y minutos salían siempre a cero.
 *
 *   npm run build && npm run preview
 *   node pruebas/convocatoria.mjs
 */
import { chromium } from 'playwright';
import { mock, PLAYERS, MATCHES, CLUB_ROW, USER, j } from './mock.mjs';

const BASE = process.env.URL ?? 'http://localhost:4173';
let fallos = 0;
const comprueba = (nombre, bien, detalle) => {
  console.log(`    ${bien ? '✓' : '✗'} ${nombre}${detalle ? `  (${detalle})` : ''}`);
  if (!bien) fallos++;
};

const CONV = {
  id: 'c1', match_id: 'm1', team_id: 't1', slots: 18, meeting_time: '10:00', meeting_place: 'Campo',
  kit: 'Azul', notes: '', status: 'borrador', sent_at: null,
  /* La última de la plantilla no tiene línea: entró después. */
  entries: PLAYERS.slice(0, -1).map((p, i) => ({ playerId: p.id, selected: i < 2, response: 'pendiente' })),
};

const navegador = await chromium.launch({ executablePath: process.env.CHROMIUM ?? undefined });
const ctx = await navegador.newContext({ viewport: { width: 393, height: 852 } });
const page = await ctx.newPage();
await mock(page, { club: { ...CLUB_ROW, clubs: { ...CLUB_ROW.clubs, sport: 'futbol' } } });
let conv = CONV;
let partido = MATCHES[0];
await page.route('**/rest/v1/callups**', (r) => {
  if (r.request().method() !== 'POST') return r.fulfill(j([conv]));
  conv = { ...conv, ...r.request().postDataJSON() };
  return r.fulfill(j(conv));
});
await page.route('**/rest/v1/matches**', (r) => {
  if (r.request().method() !== 'POST') return r.fulfill(j([partido]));
  partido = { ...partido, ...r.request().postDataJSON() };
  return r.fulfill(j(partido));
});
await page.addInitScript((u) => sessionStorage.setItem('p360.desbloqueado', u), USER);
await page.goto(`${BASE}/app/partidos/m1`, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const main = page.locator('main');

console.log('\n  quién va\n');
await main.getByRole('button', { name: /^Respuesta de Ainhoa/ }).click();
await page.waitForTimeout(400);
comprueba('un toque apunta que va', conv.entries[0].response === 'confirmada', conv.entries[0].response);

const ultima = PLAYERS.at(-1);
await main.locator('ul > li', { hasText: ultima.name.split(' ')[1] }).locator('button').first().click();
await page.waitForTimeout(400);
comprueba('se puede convocar a quien entró después', conv.entries.some((e) => e.playerId === ultima.id && e.selected));

const hora = page.getByLabel('Hora de citación');
await hora.fill('09:45');
comprueba('escribir no guarda a cada tecla', conv.meeting_time === '10:00', conv.meeting_time);
await hora.blur();
await page.waitForTimeout(300);
comprueba('se guarda al salir del campo', conv.meeting_time === '09:45', conv.meeting_time);

console.log('\n  el resultado\n');
await page.getByRole('tab', { name: 'Resultado' }).or(main.getByRole('button', { name: 'Resultado', exact: true })).first().click();
await main.getByLabel('Goles de Nosotros').fill('3');
await main.getByLabel(`Goles de ${MATCHES[0].opponent}`).fill('1');
await main.getByLabel(/^Goles de Ainhoa/).fill('2');
await main.getByLabel(/^Min\. de Ainhoa/).fill('70');
await main.getByRole('button', { name: 'Guardar resultado' }).click();
await page.waitForTimeout(800);
comprueba('el partido queda jugado con su marcador',
  partido.status === 'jugado' && partido.result_own === 3 && partido.result_rival === 1,
  `${partido.status} ${partido.result_own}-${partido.result_rival}`);
const linea = conv.entries.find((e) => e.playerId === PLAYERS[0].id);
comprueba('y lo suyo en la convocatoria', linea.goals === 2 && linea.minutes === 70, JSON.stringify(linea));

await page.getByRole('link', { name: /partidos/i }).first().click();
await page.waitForTimeout(300);
await page.evaluate((id) => { history.pushState({}, '', `/app/plantilla/${id}`); dispatchEvent(new PopStateEvent('popstate')); }, PLAYERS[0].id);
await page.waitForTimeout(600);
const ficha = await page.locator('main').innerText();
comprueba('la ficha suma sus goles y minutos', /70\s*Minutos/i.test(ficha) && /2\s*Goles/i.test(ficha));

console.log('\n  el enlace de la familia\n');
{
  const movil = await navegador.newContext({ viewport: { width: 393, height: 852 } });
  const p = await movil.newPage();
  let respuesta = 'pendiente';
  let enviado = null;
  await p.route('**/rest/v1/rpc/convocatoria_publica', (r) => r.fulfill(j({
    abierta: true, club: 'CE Exemple', escudo: null, equipo: 'Cadete A', rival: 'CE Andratx', casa: true,
    fecha: '2027-01-10', hora: '11:00', campo: 'Campo', citacion: '10:00', lugar: 'Vestuarios',
    equipacion: 'Azul', notas: '', jugadores: [{ id: 'p0', nombre: 'Ainhoa R.', respuesta }],
  })));
  await p.route('**/rest/v1/rpc/responder_convocatoria', (r) => {
    enviado = r.request().postDataJSON();
    respuesta = enviado.p_respuesta;
    return r.fulfill({ status: 204 });
  });
  await p.goto(`${BASE}/convocatoria/abc`, { waitUntil: 'networkidle' });
  comprueba('se abre sin cuenta y lleva la marca', /Hecho con\s*Playoff360/.test(await p.locator('body').innerText()));
  await p.getByRole('button', { name: 'Ainhoa R.: No va' }).click();
  await p.waitForTimeout(400);
  comprueba('«No va» llega al servidor', enviado?.p_respuesta === 'rechazada' && enviado?.p_token === 'abc');
  comprueba('y queda marcado', await p.getByRole('button', { name: 'Ainhoa R.: No va' }).getAttribute('aria-pressed') === 'true');
  if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/familia.png` });
}

await navegador.close();
if (fallos) { console.log(`\n  ✗ ${fallos} mal\n`); process.exit(1); }
console.log('\n  Convocatoria y resultado se guardan.\n');
