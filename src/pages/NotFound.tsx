import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-5 py-12 text-center text-foreground">
      <p className="mb-4 text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
        JapanFlow / Navegação
      </p>
      <svg
        viewBox="0 0 480 300"
        className="w-full max-w-[440px] motion-safe:animate-[jf404-enter_500ms_ease-out]"
        role="img"
        aria-label="Barreira de trânsito com cones e placa 404"
      >
        <style>{`@keyframes jf404-enter {from {opacity:0; transform:translateY(8px)} to {opacity:1; transform:translateY(0)}} @keyframes jf404-light {0%,100% {opacity:1} 50% {opacity:.55}}`}</style>
        <defs>
          <pattern
            id="jf404-stripes"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(42)"
          >
            <rect width="48" height="48" fill="#f5f1e9" />
            <rect width="24" height="48" fill="#D61B16" />
          </pattern>
          <linearGradient id="jf404-sign" x2="1" y2="1">
            <stop stopColor="#ffe17a" />
            <stop offset="1" stopColor="#efb52b" />
          </linearGradient>
        </defs>
        <ellipse cx="240" cy="269" rx="210" ry="15" fill="currentColor" opacity=".09" />
        <g fill="#555963">
          <rect x="126" y="84" width="15" height="169" rx="3" />
          <rect x="339" y="84" width="15" height="169" rx="3" />
          <rect x="111" y="250" width="45" height="12" rx="3" />
          <rect x="324" y="250" width="45" height="12" rx="3" />
        </g>
        <rect
          x="105"
          y="92"
          width="270"
          height="71"
          rx="5"
          fill="url(#jf404-stripes)"
          stroke="#a91310"
          strokeWidth="2"
        />
        <rect
          x="105"
          y="195"
          width="270"
          height="38"
          rx="4"
          fill="url(#jf404-stripes)"
          stroke="#a91310"
          strokeWidth="2"
        />
        {[133, 347].map((x) => (
          <g key={x}>
            <rect x={x - 8} y="65" width="16" height="28" rx="3" fill="#555963" />
            <circle cx={x} cy="56" r="21" fill="#a91310" />
            <circle cx={x} cy="56" r="16" fill="#e58a23" />
            <circle
              cx={x}
              cy="56"
              r="10"
              fill="#ffe17a"
              className="motion-safe:animate-[jf404-light_1.8s_ease-in-out_infinite]"
            />
          </g>
        ))}
        <rect
          x="182"
          y="78"
          width="116"
          height="116"
          rx="8"
          transform="rotate(45 240 136)"
          fill="url(#jf404-sign)"
          stroke="#f8efc7"
          strokeWidth="5"
        />
        <rect
          x="190"
          y="86"
          width="100"
          height="100"
          rx="4"
          transform="rotate(45 240 136)"
          fill="none"
          stroke="#88621b"
          strokeWidth="2"
        />
        <text
          x="240"
          y="150"
          textAnchor="middle"
          fontSize="47"
          fontWeight="800"
          fill="#282a30"
          letterSpacing="4"
        >
          404
        </text>
        {[70, 410].map((x) => (
          <g key={x}>
            <path d={`M ${x - 9} 178 H ${x + 9} L ${x + 32} 256 H ${x - 32} Z`} fill="#D61B16" />
            <path
              d={`M ${x - 15} 198 H ${x + 15} L ${x + 19} 212 H ${x - 19} Z M ${x - 24} 229 H ${x + 24} L ${x + 28} 243 H ${x - 28} Z`}
              fill="#f5f1e9"
            />
            <rect x={x - 40} y="254" width="80" height="12" rx="3" fill="#A91310" />
          </g>
        ))}
      </svg>
      <h1 className="mt-4 max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">
        Página não encontrada
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
        Ops! Parece que encontramos um desvio no caminho. A página que você procura não existe ou
        foi movida.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline focus-visible:outline-2"
        >
          Ir para o início
        </Link>
        <button
          type="button"
          onClick={() => window.history.back()}
          className="rounded-xl border border-border px-6 py-3 text-sm font-semibold hover:bg-muted focus-visible:outline focus-visible:outline-2"
        >
          Voltar
        </button>
      </div>
      <p className="mt-8 text-xs text-muted-foreground">
        Se o problema persistir, entre em contato com o TI.
      </p>
    </main>
  );
}
