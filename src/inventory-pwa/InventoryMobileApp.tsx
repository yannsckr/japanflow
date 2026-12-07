import { useEffect, useState, type FormEvent } from 'react';
import { doc, getDocFromServer } from 'firebase/firestore';
import { LogOut, PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '@/contexts/AppContext';
import { auth, db } from '@/lib/firebase';
import { getClientPublicIp, isIpAllowed } from '@/lib/networkGuard';
import { userCanAccessExternally } from '@/lib/externalAccess';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ThemeToggleButton from '@/components/ThemeToggleButton';
import ForcePasswordChangeDialog from '@/components/ForcePasswordChangeDialog';
import InventoryPage from '@/pages/InventoryPage';
import { canUseInventory } from './inventoryAccess';

type Access = { key: string; allowed: boolean; reason?: string };

export default function InventoryMobileApp() {
  const { authenticatedUser, currentUser, authLoading, login, logout } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [access, setAccess] = useState<Access | null>(null);
  const [retry, setRetry] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);

  const uid = auth.currentUser?.uid;
  const userId = authenticatedUser?.id;
  const role = authenticatedUser?.role;
  const eligible = canUseInventory(authenticatedUser) && currentUser?.id === userId;
  const key = uid && userId ? [uid, userId, role, eligible, retry].join(':') : '';

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    if (authLoading || !uid || !userId || !eligible || !key) return;
    let cancelled = false;
    const settle = (allowed: boolean, reason?: string) => {
      if (!cancelled && auth.currentUser?.uid === uid) setAccess({ key, allowed, reason });
    };
    void (async () => {
      try {
        const link = await getDocFromServer(doc(db, 'auth_links', uid));
        const profile = await getDocFromServer(doc(db, 'users', userId));
        const data = profile.data();
        if (
          !link.exists() ||
          link.data().active === false ||
          link.data().user_id !== userId ||
          !profile.exists() ||
          !data ||
          !canUseInventory({ ...data, id: userId })
        ) {
          settle(false, 'Sua conta não está autorizada para o Inventário.');
          return;
        }
        if (data.role !== 'admin' || role !== 'admin') {
          const ip = await getClientPublicIp();
          if (!isIpAllowed(ip) && !(await userCanAccessExternally(userId))) {
            settle(
              false,
              'Conecte-se à rede da empresa ou solicite autorização de acesso externo.'
            );
            return;
          }
        }
        settle(true);
      } catch {
        settle(
          false,
          'Não foi possível verificar a sessão. Confira sua conexão e tente novamente.'
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authLoading, uid, userId, eligible, key, role]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !online) return;
    setBusy(true);
    setAccess(null);
    try {
      await login(username.trim(), password);
      setPassword('');
    } catch {
      toast.error('Não foi possível entrar. Confira suas credenciais.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (!window.confirm('Sair do Inventário? Dados ainda não salvos serão descartados.')) return;
    setAccess(null);
    setPassword('');
    try {
      await logout();
    } catch {
      toast.error('Não foi possível encerrar a sessão.');
    }
  }

  const verified = Boolean(key && access?.key === key && access.allowed && eligible);

  return (
    <div className="inventory-mobile bg-background text-foreground">
      <header className="inventory-mobile-header border-b border-border bg-card">
        <div className="flex min-w-0 items-center gap-3">
          <PackageCheck className="h-7 w-7 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold leading-tight">JapanFlow</p>
            <p className="text-xs text-muted-foreground">Inventário · Japan Imports</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggleButton />
          {authenticatedUser && (
            <Button variant="ghost" size="icon" aria-label="Sair" onClick={handleLogout}>
              <LogOut className="h-5 w-5" />
            </Button>
          )}
        </div>
      </header>
      <main className="inventory-mobile-content">
        {!online && (
          <p role="alert" className="mb-3 rounded-xl border border-warning p-3 text-sm">
            Sem conexão. Não finalize nem salve localizações até restabelecer a rede.
          </p>
        )}
        {authLoading ? (
          <p role="status" className="p-5 text-center">
            Verificando sessão...
          </p>
        ) : !authenticatedUser ? (
          <form onSubmit={handleLogin} className="jf-surface mx-auto max-w-md space-y-4 p-5">
            <h1 className="text-2xl font-semibold">Acesse o Inventário</h1>
            <p className="text-sm text-muted-foreground">Use suas credenciais do JapanFlow.</p>
            <div className="space-y-2">
              <Label htmlFor="inventory-username">Usuário</Label>
              <Input
                id="inventory-username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={busy}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="inventory-password">Senha</Label>
              <Input
                id="inventory-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={busy}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy || !online}>
              {busy ? 'Entrando...' : 'Entrar'}
            </Button>
          </form>
        ) : !eligible || (access?.key === key && !access.allowed) ? (
          <section className="jf-surface space-y-3 p-5" role="alert">
            <h1 className="font-semibold">Acesso não autorizado</h1>
            <p className="text-sm text-muted-foreground">
              {eligible ? access?.reason : 'Seu perfil não tem acesso ao Inventário.'}
            </p>
            {eligible && <Button onClick={() => setRetry((n) => n + 1)}>Tentar novamente</Button>}
          </section>
        ) : !verified ? (
          <p role="status" className="p-5 text-center">
            Validando acesso ao Inventário...
          </p>
        ) : (
          <>
            <ForcePasswordChangeDialog />
            <p className="mb-3 text-xs text-muted-foreground">Sessão: {authenticatedUser.name}</p>
            <InventoryPage key={key} online={online} />
          </>
        )}
      </main>
    </div>
  );
}
