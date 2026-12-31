/**
 * QUE UNA CLAVE MALA NO TAPE A UNA BUENA.
 *
 *   node pruebas/modelo.mjs
 */
import { build } from 'esbuild';

let fallos = 0;
const comprueba = (nombre, bien, detalle) => {
  console.log(`    ${bien ? '✓' : '✗'} ${nombre}${detalle ? `  (${detalle})` : ''}`);
  if (!bien) fallos++;
};
const { outputFiles } = await build({ entryPoints: ['netlify/functions/_modelo.mts'], format: 'esm', write: false, bundle: true });
const { responde } = await import(`data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`);
console.error = () => {};

const json = (estado, cuerpo) => new Response(JSON.stringify(cuerpo), { status: estado });
const turnos = [{ role: 'user', content: 'hola' }];
let llamadas = [];
const api = (anthropic, gemini) => {
  llamadas = [];
  globalThis.fetch = async (url) => {
    const quien = String(url).includes('anthropic') ? 'anthropic' : 'gemini';
    llamadas.push(quien);
    return quien === 'anthropic' ? anthropic() : gemini();
  };
};
const bienA = () => json(200, { content: [{ type: 'text', text: 'soy A' }] });
const bienG = () => json(200, { candidates: [{ content: { parts: [{ text: 'soy G' }] } }] });
const claveMala = () => json(400, { error: { message: 'API key not valid' } });

process.env.ANTHROPIC_API_KEY = 'a';
process.env.GEMINI_API_KEY = 'g';
api(bienA, claveMala);
comprueba('con las dos, contesta Anthropic', await responde('s', turnos) === 'soy A' && llamadas.join() === 'anthropic');
api(claveMala, bienG);
comprueba('si una clave falla, contesta la otra', await responde('s', turnos) === 'soy G', llamadas.join());
api(() => json(400, { error: { message: 'Your credit balance is too low' } }), claveMala);
const e = await responde('s', turnos).catch((x) => x);
comprueba('sin saldo, lo dice', /saldo/.test(e.message), e.message);

if (fallos) { console.log(`\n  ✗ ${fallos} mal\n`); process.exit(1); }
console.log('\n  El asistente contesta con la clave que sirva.\n');
