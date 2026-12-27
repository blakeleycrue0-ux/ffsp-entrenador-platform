/**
 * El marco de las páginas que abre una familia desde un enlace, sin cuenta: el
 * escudo del club arriba y la marca al pie. No lleva el armazón de la
 * aplicación, para que no haya nada que acabe pidiendo una contraseña.
 */
export function PaginaPublica({ children, club, escudo }: {
  children: React.ReactNode; club?: string | null; escudo?: string | null;
}) {
  return (
    <div className="min-h-dvh bg-surface">
      <div className="mx-auto w-full max-w-xl px-4 pt-6">
        {club && (
          <div className="mb-6 flex items-center gap-3">
            {escudo
              ? <img src={escudo} alt="" className="size-10 rounded-xl object-cover" />
              /* escala-ok: blanco sobre el azul de marca, que no se da la vuelta con el tema */
              : <div className="flex size-10 items-center justify-center rounded-xl bg-marca-fondo text-sm font-bold text-white">
                  {club.slice(0, 2).toUpperCase()}
                </div>}
            <p className="font-titulo text-base font-semibold text-ink-900">{club}</p>
          </div>
        )}
        {children}
        <footer className="mt-10 pb-10 text-center">
          <a href="/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-ink-500">
            Hecho con <span className="font-titulo font-semibold text-ink-700">Playoff360</span>
          </a>
          <p className="mt-1 text-xs text-ink-500">Gestión de clubes deportivos</p>
        </footer>
      </div>
    </div>
  );
}
