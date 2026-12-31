/** Cifras dibujadas con puntos, como en un panel. Se leen igual que el texto. */

/* Cinco columnas por siete filas: cada número es un dibujo, sin tipografía que cargar. */
const DIBUJOS: Record<string, string[]> = {
  '0': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ':': ['.', '.', '#', '.', '#', '.', '.'],
  '—': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
};

export function CifraPuntos({ valor, alto = 52 }: { valor: string; alto?: number }) {
  const puntos: { x: number; y: number }[] = [];
  let x = 0;
  for (const letra of valor) {
    const dibujo = DIBUJOS[letra];
    if (!dibujo) continue;
    dibujo.forEach((fila, y) => {
      [...fila].forEach((c, i) => { if (c === '#') puntos.push({ x: x + i, y }); });
    });
    x += dibujo[0].length + 1;
  }
  const ancho = Math.max(1, x - 1);

  return (
    <>
      <span className="sr-only">{valor === '—' ? 'sin datos' : valor}</span>
      <svg
        aria-hidden
        viewBox={`0 0 ${ancho} 7`}
        height={alto}
        width={(alto * ancho) / 7}
        className="max-w-full shrink-0 fill-current"
      >
        {puntos.map((p) => <circle key={`${p.x}-${p.y}`} cx={p.x + 0.5} cy={p.y + 0.5} r={0.46} />)}
      </svg>
    </>
  );
}
