import type { ReactNode } from 'react';
import Link from 'next/link';
import { VelarBrand } from './VelarBrand';

type LegalPageProps = {
  title: string;
  intro: string;
  updatedAt: string;
  children: ReactNode;
};

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed text-on-surface-variant">{children}</div>
    </section>
  );
}

/** Marco común de las páginas públicas de términos y privacidad. */
export function LegalPage({ title, intro, updatedAt, children }: LegalPageProps) {
  return (
    <div className="min-h-screen bg-background text-on-surface" style={{ fontFamily: 'Inter, sans-serif' }}>
      <header className="border-b border-outline-variant/20 bg-surface">
        <div className="mx-auto flex h-16 max-w-[720px] items-center justify-between px-5">
          <Link href="/" className="flex items-center" aria-label="VELAR">
            <VelarBrand size="sm" darkSurface />
          </Link>
          <Link href="/login" className="text-sm font-medium text-primary hover:underline">
            Iniciar sesión
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-5 py-12 md:py-16">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl" style={{ fontFamily: 'Geist' }}>
          {title}
        </h1>
        <p className="mt-3 text-sm text-on-surface-variant">Última actualización: {updatedAt}</p>
        <p className="mt-6 text-lg leading-relaxed text-on-surface-variant">{intro}</p>
        <div className="mt-10 space-y-10">{children}</div>
        <nav aria-label="Documentos legales" className="mt-12 flex gap-6 border-t border-outline-variant/30 pt-6 text-sm">
          <Link href="/terminos" className="text-primary hover:underline">Términos de uso</Link>
          <Link href="/privacidad" className="text-primary hover:underline">Política de privacidad</Link>
        </nav>
      </main>
    </div>
  );
}
