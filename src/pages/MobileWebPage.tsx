import { useEffect, useState, lazy, Suspense } from 'react';
import { doc, getDocFromServer } from 'firebase/firestore';
import { useApp } from '@/contexts/AppContext';
import { auth, db } from '@/lib/firebase';
import { getClientPublicIp, isIpAllowed } from '@/lib/networkGuard';
import { userCanAccessExternally } from '@/lib/externalAccess';
import { isMobileWebUser } from '@/cosmos/mobile/roles/motoboy/mobileWebAccess';
import MotoboyLogin from '@/cosmos/mobile/roles/motoboy/MotoboyLogin';
const Experience = lazy(() => import('@/cosmos/mobile/roles/motoboy/MotoboyExperience'));

export default function MobileWebPage() {
  const { authenticatedUser, currentUser, authLoading, logout } = useApp();
  const uid = authenticatedUser ? auth.currentUser?.uid : undefined;
  const userId = authenticatedUser?.id;
  const eligible = isMobileWebUser(authenticatedUser) && !!userId && currentUser?.id === userId;
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let disposed = false;
    setVerifiedUid(null);
    setDenied(false);
    if (!eligible || !uid || !userId || authLoading) return;
    void (async () => {
      try {
        if (auth.currentUser?.uid !== uid) throw new Error('Sessão inválida');
        // A leitura é uma prova de autorização pelas rules, mesmo sem documento materializado.
        await getDocFromServer(doc(db, 'mobile_web_access', userId));
        const ip = await getClientPublicIp();
        if (!isIpAllowed(ip) && !(await userCanAccessExternally(userId)))
          throw new Error('Rede não autorizada');
        if (!disposed && auth.currentUser?.uid === uid) setVerifiedUid(uid);
      } catch {
        if (!disposed) setDenied(true);
      }
    })();
    return () => {
      disposed = true;
    };
  }, [eligible, uid, userId, authLoading, retry]);
  if (authLoading)
    return (
      <p role="status" className="p-8">
        Validando sessão…
      </p>
    );
  if (!authenticatedUser) return <MotoboyLogin web />;
  if (!eligible || denied)
    return (
      <main className="jf-moto-blocked" role="alert">
        <h1>Acesso não autorizado ou não confirmado</h1>
        <p>Confira a conta, a conexão e a permissão de acesso externo.</p>
        {eligible && (
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Tentar novamente
          </button>
        )}
        <button type="button" onClick={() => void logout()}>
          Sair da conta
        </button>
      </main>
    );
  if (!uid || verifiedUid !== uid || auth.currentUser?.uid !== uid)
    return (
      <p role="status" className="p-8">
        Validando acesso Mobile Web…
      </p>
    );
  return (
    <Suspense
      fallback={
        <p role="status" className="p-8">
          Carregando JapanFlow…
        </p>
      }
    >
      <Experience web />
    </Suspense>
  );
}
