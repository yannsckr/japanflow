import { Link } from 'react-router-dom';
import { ArrowLeft, Home, SearchX } from 'lucide-react';

const NotFoundPage = () => {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col items-center justify-center gap-10 px-6 py-16 text-center">
        <div className="jf-broken-scene">
          <div className="jf-broken-halo" />
          <div className="jf-broken-core">
            <div className="jf-broken-face">
              <span />
              <span />
              <span className="jf-broken-mouth" />
            </div>
            <div className="jf-broken-crack jf-broken-crack-a" />
            <div className="jf-broken-crack jf-broken-crack-b" />
          </div>
          <div className="jf-broken-chip jf-broken-chip-a" />
          <div className="jf-broken-chip jf-broken-chip-b" />
          <div className="jf-broken-chip jf-broken-chip-c" />
          <div className="jf-broken-ring jf-broken-ring-a" />
          <div className="jf-broken-ring jf-broken-ring-b" />
        </div>

        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/70 px-4 py-2 text-sm text-muted-foreground shadow-sm backdrop-blur">
            <SearchX className="h-4 w-4" />
            Erro 404 · seção não encontrada
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Oops... essa seção quebrou no caminho.
          </h1>
          <p className="mx-auto max-w-2xl text-base text-muted-foreground sm:text-lg">
            A página que você tentou acessar não existe, foi movida ou está temporariamente
            indisponível. Volte para o início ou retorne à tela anterior para continuar usando o
            JapanFlow.
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <Link
            to="/"
            className="inline-flex min-w-[180px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground shadow transition hover:opacity-95"
          >
            <Home className="h-4 w-4" />
            Ir para o início
          </Link>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex min-w-[180px] items-center justify-center gap-2 rounded-xl border border-border bg-background px-5 py-3 text-sm font-medium shadow-sm transition hover:bg-accent hover:text-accent-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
