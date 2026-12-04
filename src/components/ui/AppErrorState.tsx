import { AlertTriangle, RotateCcw } from 'lucide-react';

type AppErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
};

export const AppErrorState = ({
  title = 'Algo deu errado ao consultar esta seção',
  description = 'Tente novamente em instantes. Se o problema persistir, atualize a página ou entre em contato com o TI.',
  onRetry,
}: AppErrorStateProps) => {
  return (
    <div className="flex min-h-[40vh] items-center justify-center px-6 py-10">
      <div className="w-full max-w-xl rounded-3xl border border-destructive/20 bg-card/80 p-8 text-center shadow-lg backdrop-blur">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-3 text-sm text-muted-foreground sm:text-base">{description}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground shadow transition hover:opacity-95"
          >
            <RotateCcw className="h-4 w-4" />
            Tentar novamente
          </button>
        ) : null}
      </div>
    </div>
  );
};
