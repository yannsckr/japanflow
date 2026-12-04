import { LoaderCircle, Sparkles } from 'lucide-react';

type SectionLoadingProps = {
  title?: string;
  description?: string;
};

export const SectionLoading = ({
  title = 'Consultando seção',
  description = 'Carregando as informações do JapanFlow e preparando a experiência...',
}: SectionLoadingProps) => {
  return (
    <div className="flex min-h-[50vh] w-full items-center justify-center px-6 py-12">
      <div className="w-full max-w-2xl rounded-3xl border border-border/60 bg-card/70 p-8 shadow-xl backdrop-blur">
        <div className="mb-8 flex items-center justify-center">
          <div className="jf-loading-orb">
            <div className="jf-loading-orb__inner">
              <LoaderCircle className="h-9 w-9 animate-spin" />
            </div>
            <div className="jf-loading-orb__ring jf-loading-orb__ring--a" />
            <div className="jf-loading-orb__ring jf-loading-orb__ring--b" />
            <div className="jf-loading-orb__scan" />
          </div>
        </div>

        <div className="space-y-3 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-background/70 px-3 py-1 text-xs font-medium uppercase tracking-[0.25em] text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5" />
            Processando
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mx-auto max-w-xl text-sm text-muted-foreground sm:text-base">
            {description}
          </p>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <div className="jf-loading-card" />
          <div className="jf-loading-card jf-loading-card--delay" />
          <div className="jf-loading-card jf-loading-card--delay-2" />
        </div>
      </div>
    </div>
  );
};
