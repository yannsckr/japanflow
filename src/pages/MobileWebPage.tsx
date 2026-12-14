import { useEffect, useState, lazy, Suspense } from 'react';
import { doc, getDocFromServer } from 'firebase/firestore';
import { useApp } from '@/contexts/AppContext';
import { auth, db } from '@/lib/firebase';
import { getClientPublicIp, isIpAllowed } from '@/lib/networkGuard';
import { userCanAccessExternally } from '@/lib/externalAccess';
import { isMobileWebUser } from '@/cosmos/mobile/roles/motoboy/mobileWebAccess';
import MotoboyLogin from '@/cosmos/mobile/roles/motoboy/MotoboyLogin';
import { LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import './mobile-web-feedback.css';
import AdminPopupAlert from '@/components/AdminPopupAlert';

const Experience = lazy(() => import('@/cosmos/mobile/roles/motoboy/MotoboyExperience'));
type Phase = 'checking' | 'identity' | 'authorization' | 'network' | 'loading';
const messages: Record<Phase, { title: string; description: string; code: string }> = {
  checking: {
    title: 'Verificando acesso',
    description: 'Estamos confirmando sua sessão e as permissões do Mobile Web.',
    code: 'VALIDANDO SESSÃO',
  },
  identity: {
    title: 'Acesso restrito',
    description:
      'Esta área é reservada às contas de motoboy autorizadas. Entre com uma conta habilitada.',
    code: 'JF-MOBILE-01',
  },
  authorization: {
    title: 'Não foi possível confirmar o acesso',
    description:
      'Confira a conexão e tente novamente. Se o problema continuar, solicite ao TI a conferência das suas permissões.',
    code: 'JF-MOBILE-02',
  },
  network: {
    title: 'Rede não autorizada',
    description:
      'Use a rede da empresa ou solicite ao TI a confirmação da permissão de acesso externo.',
    code: 'JF-MOBILE-03',
  },
  loading: {
    title: 'Preparando sua jornada',
    description: 'Carregando o JapanFlow Mobile.',
    code: 'CARREGANDO',
  },
};
function MobileFeedback({
  phase,
  onRetry,
  onLogout,
}: {
  phase: Phase;
  onRetry?: () => void;
  onLogout?: () => void;
}) {
  const waiting = phase === 'checking' || phase === 'loading';
  const message = messages[phase];
  return (
    <main
      className="jf-mobile-feedback"
      role={waiting ? 'status' : 'alert'}
      aria-live="polite"
      aria-busy={waiting}
    >
      <div className="jf-mobile-feedback-card">
        <div className="jf-mobile-feedback-brand">
          JAPAN<span>FLOW</span>
          <small>MOBILE</small>
        </div>
        <div className="jf-mobile-feedback-art" aria-hidden="true">
          {waiting ? (
            <div className="jf-mobile-feedback-orbit">
              <ShieldCheck size={44} />
            </div>
          ) : (
            <svg viewBox="0 0 320 190" width="280" fill="none">
              <ellipse cx="160" cy="171" rx="138" ry="10" fill="currentColor" opacity=".08" />
              <path
                d="M160 15 226 40V91C226 128 197 150 160 166 123 150 94 128 94 91V40Z"
                fill="#D61B16"
                opacity=".12"
                stroke="#D61B16"
                strokeWidth="4"
              />
              <rect x="132" y="79" width="56" height="47" rx="9" fill="#D61B16" />
              <path d="M142 79V65a18 18 0 0 1 36 0v14" stroke="#D61B16" strokeWidth="9" />
              <circle cx="160" cy="98" r="5" fill="white" />
              <path d="M160 102v10" stroke="white" strokeWidth="4" strokeLinecap="round" />
              <path d="M35 108h16l18 53H17Z M269 108h16l18 53h-52Z" fill="#D61B16" />
              <path d="M27 132h32l5 13H22Z M261 132h32l5 13h-42Z" fill="#F5F1E9" />
              <path d="M12 162h62v9H12Z M246 162h62v9h-62Z" fill="#A91310" />
            </svg>
          )}
        </div>
        <p className="jf-mobile-feedback-code">{message.code}</p>
        <h1>{message.title}</h1>
        <p className="jf-mobile-feedback-description">{message.description}</p>
        {!waiting && (
          <div className="jf-mobile-feedback-actions">
            {onRetry && (
              <button type="button" onClick={onRetry}>
                <RefreshCw size={18} /> Tentar novamente
              </button>
            )}
            {onLogout && (
              <button type="button" className="jf-mobile-feedback-secondary" onClick={onLogout}>
                <LogOut size={18} /> Sair da conta
              </button>
            )}
          </div>
        )}
        <p className="jf-mobile-feedback-footer">JapanFlow · Acesso seguro</p>
      </div>
    </main>
  );
}

export default function MobileWebPage() {
  const { authenticatedUser, currentUser, authLoading, logout } = useApp();
  const uid = authenticatedUser ? auth.currentUser?.uid : undefined;
  const userId = authenticatedUser?.id;
  const eligible = isMobileWebUser(authenticatedUser) && !!userId && currentUser?.id === userId;
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [denied, setDenied] = useState<'authorization' | 'network' | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let disposed = false;
    setVerifiedUid(null);
    setDenied(null);
    if (!eligible || !uid || !userId || authLoading) return;
    void (async () => {
      let stage = 'session';
      try {
        if (auth.currentUser?.uid !== uid) throw new Error('Sessão inválida');
        stage = 'firestore-probe';
        await getDocFromServer(doc(db, 'mobile_web_access', userId));
        stage = 'network-policy';
        const ip = await getClientPublicIp();
        if (!isIpAllowed(ip) && !(await userCanAccessExternally(userId))) {
          if (!disposed) setDenied('network');
          return;
        }
        if (!disposed && auth.currentUser?.uid === uid) setVerifiedUid(uid);
      } catch (error) {
        if (!disposed) {
          const code =
            error && typeof error === 'object' && 'code' in error ? String(error.code) : 'unknown';
          console.warn('[JapanFlow Mobile] authorization', stage, code);
          setDenied('authorization');
        }
      }
    })();
    return () => {
      disposed = true;
    };
  }, [eligible, uid, userId, authLoading, retry]);
  if (authLoading) return <MobileFeedback phase="checking" />;
  if (!authenticatedUser) return <MotoboyLogin web />;
  if (!eligible || denied)
    return (
      <MobileFeedback
        phase={!eligible ? 'identity' : denied!}
        onRetry={
          eligible
            ? () => {
                setDenied(null);
                setVerifiedUid(null);
                setRetry((value) => value + 1);
              }
            : undefined
        }
        onLogout={() => void logout()}
      />
    );
  if (!uid || verifiedUid !== uid || auth.currentUser?.uid !== uid)
    return <MobileFeedback phase="checking" />;
  return (
    <Suspense fallback={<MobileFeedback phase="loading" />}>
      <Experience web />
      <AdminPopupAlert key={userId} allOnly />
    </Suspense>
  );
}
