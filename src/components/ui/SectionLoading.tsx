import { useEffect, useState } from 'react';

type SectionLoadingProps = { title?: string; description?: string };

// Não atrasa o conteúdo: apenas adia a exibição do placeholder em carregamentos rápidos.
export const SectionLoading = ({
  title = 'Carregando seção',
  description,
}: SectionLoadingProps) => {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 140);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div role="status" aria-live="polite" className="min-w-0 w-full">
      <span className="sr-only">
        {title}
        {description ? ': ' + description : ''}
      </span>
      {visible && (
        <div aria-hidden="true" className="jf-section-skeleton space-y-3">
          <div className="h-5 w-40 max-w-full rounded-md bg-muted" />
          <div className="h-9 w-full rounded-xl border border-border/60 bg-card" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="jf-block min-w-0 space-y-3 rounded-2xl border border-border/60 bg-card p-3"
              >
                <div className="h-4 w-3/4 rounded bg-muted" />
                <div className="h-3 w-1/2 rounded bg-muted" />
                <div className="h-3 w-5/6 rounded bg-muted" />
                <div className="h-8 rounded-lg bg-muted/60" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
