import { confirmOtaPilotStartup } from '@/releases/ota/components/otaPilotStartup';
import { useOtaOperationalState } from '@/releases/ota/useOtaOperationalState';
import { useOtaAutomaticUpdate } from '@/releases/ota/useOtaAutomaticUpdate';
import { useOtaDeviceReport } from '@/releases/ota/useOtaDeviceReport';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera as NativeCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { enableCosmosPush, disableCosmosPush } from './cosmosPush';
import { startLocationWatcher } from './nativeLocation';
import { useNavigate } from 'react-router-dom';
import { mobileWebHomePath } from '@/lib/mobileWebHosting';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bike,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  History,
  Home,
  LogOut,
  Map,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  RefreshCw,
  Palette,
  Send,
  UserRound,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '@/contexts/AppContext';
import { useThemeToggle } from '@/hooks/useThemeToggle';
import ChatPage from '@/pages/ChatPage';
import VersionInfo from '@/releases/VersionInfo';
import MotoboyMap from './MotoboyMap';
import MotoboyJourneyManager from './MotoboyJourneyManager';
import { useJourneyDay } from './useJourneyDay';
import { useJourneyGpsRecording } from './useJourneyGpsRecording';
import { useMotoboyRides, type Ride } from './useMotoboyRides';
import { canOperateRide } from './rideSyncPolicy';
import { isRideActionScreen, wasSelectedRideRemoved } from './rideSelectionSync';
import { finishRide, reportRideOccurrence, startRide } from './motoboyWorkflow';
import { rideOperationErrorMessage } from './rideOperationErrors';
import logoLight from '@/assets/japanflow-logo-light.png';
import './motoboy-app.css';

type Screen =
  | 'home'
  | 'rides'
  | 'detail'
  | 'map'
  | 'proof'
  | 'success'
  | 'chat'
  | 'notifications'
  | 'history'
  | 'journey'
  | 'incident'
  | 'profile'
  | 'offline'
  | 'gps';
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR') : '—');
// Datas civis usam o fuso local, evitando que corridas mudem de dia por UTC.
const localDay = (when = new Date()) =>
  `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}`;
const rideDay = (ride: Ride) => {
  const value = ride.scheduledFor || ride.createdAt;
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value.slice(0, 10) : localDay(parsed);
};
const newestFirst = (a: Ride, b: Ride) =>
  (b.createdAt || b.scheduledFor || '').localeCompare(a.createdAt || a.scheduledFor || '') ||
  b.id.localeCompare(a.id);
const status = (r: Ride) =>
  r.status === 'accepted'
    ? 'Em execução'
    : r.status === 'completed'
      ? 'Concluída'
      : r.status === 'pending_approval'
        ? 'Aguardando aprovação'
        : 'Aguardando início';
function openRideNavigation(ride: Ride | null | undefined): boolean {
  if (!ride) return false;
  const lat = ride.destinationLat;
  const lng = ride.destinationLng;
  const hasCoordinates =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    (lat !== 0 || lng !== 0);
  const destination = hasCoordinates ? `${lat},${lng}` : ride.location?.trim();
  if (!destination) return false;
  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving&dir_action=navigate`;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
function Brand({ small = false }: { small?: boolean }) {
  return (
    <img
      src={logoLight}
      alt="JapanFlow"
      className={small ? 'jm-brand jm-brand-small' : 'jm-brand'}
    />
  );
}
function Top({
  title,
  back,
  onBell,
  onGps,
  gpsStatus = 'unknown',
  menu = false,
  onHome,
}: {
  title?: string;
  back?: () => void;
  onBell?: () => void;
  onGps?: () => void;
  gpsStatus?: 'unknown' | 'ok' | 'denied';
  menu?: boolean;
  onHome?: () => void;
}) {
  return (
    <header className="jm-top">
      {back ? (
        <button type="button" className="jm-icon" onClick={back} aria-label="Voltar">
          <ArrowLeft size={20} />
        </button>
      ) : menu ? (
        <span className="jm-top-placeholder" />
      ) : (
        <span className="jm-top-placeholder" />
      )}
      {title ? (
        <strong className="jm-top-title">{title}</strong>
      ) : (
        <button
          type="button"
          className="jm-brand-button"
          onClick={onHome}
          aria-label="Voltar ao início"
        >
          <Brand small />
        </button>
      )}
      <div className="jm-header-actions">
        {onGps && (
          <button
            type="button"
            className="jm-icon"
            onClick={onGps}
            aria-label="Permissões de GPS"
            title="GPS"
          >
            <MapPin size={19} />
            <span className={`jm-gps-dot jm-gps-${gpsStatus}`} aria-hidden="true" />
          </button>
        )}
        {onBell ? (
          <button type="button" className="jm-icon" onClick={onBell} aria-label="Notificações">
            <Bell size={20} />
          </button>
        ) : (
          <span className="jm-top-placeholder" />
        )}
      </div>
    </header>
  );
}
function Button({
  children,
  onClick,
  secondary = false,
  disabled = false,
}: {
  children: ReactNode;
  onClick: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`jm-button ${secondary ? 'jm-button-secondary' : ''}`}
    >
      {children}
    </button>
  );
}
function Card({ ride, onClick }: { ride: Ride; onClick: () => void }) {
  return (
    <button type="button" className="jm-ride-card" onClick={onClick}>
      <span className="jm-ride-head">
        <strong>#{ride.id.slice(0, 8).toUpperCase()}</strong>
        <span
          className={`jm-badge ${ride.status === 'completed' ? 'jm-badge-success' : ride.status === 'accepted' ? 'jm-badge-active' : ''}`}
        >
          {status(ride)}
        </span>
      </span>
      <strong className="jm-ride-client">{ride.clientName || 'Entrega'}</strong>
      <span className="jm-ride-address">
        <MapPin size={13} />
        {ride.location || 'Endereço não informado'}
      </span>
      <span className="jm-ride-foot">
        {ride.scheduledFor ? date(ride.scheduledFor) : 'Designada'}
        <ChevronRight size={16} />
      </span>
    </button>
  );
}
function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="jm-tile">
      <b>{value}</b>
      <small>{label}</small>
    </div>
  );
}
function HeaderText({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="jm-screen-head">
      {eyebrow && <small className="jm-eyebrow">{eyebrow}</small>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}
export default function MotoboyExperience({
  initialScreen = 'home',
  web = false,
}: {
  initialScreen?: Screen;
  web?: boolean;
}) {
  const { currentUser, logout, notifications, markNotificationRead } = useApp();
  const navigate = useNavigate();
  const { theme, setTheme } = useThemeToggle();
  useEffect(() => {
    if (localStorage.getItem('japanflow-theme') === null) setTheme('light');
  }, [setTheme]);
  const rides = useMotoboyRides(currentUser?.id);
  const operationalDay = useJourneyDay();
  useJourneyGpsRecording(currentUser?.id, rides.all, web);
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [trackingBusy, setTrackingBusy] = useState(false);
  useEffect(() => {
    if (drawer) setDrawerMounted(true);
    else if (drawerMounted) {
      const timeout = window.setTimeout(() => setDrawerMounted(false), 320);
      return () => window.clearTimeout(timeout);
    }
  }, [drawer, drawerMounted]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'accepted' | 'completed'>('all');
  const [rideDate, setRideDate] = useState(() => localDay());
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [incidentType, setIncidentType] = useState('Cliente ausente');
  const [incidentText, setIncidentText] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const ridesReady = canOperateRide(online, rides.serverConfirmed);
  const [mapSheetCollapsed, setMapSheetCollapsed] = useState(false);
  const [sheetTouchY, setSheetTouchY] = useState<number | null>(null);
  const [gpsState, setGpsState] = useState<'unknown' | 'ok' | 'denied'>('unknown');
  const gpsKey = currentUser?.id ? `japanflow:location-opt-in:${currentUser.id}` : null;
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const pushKey = currentUser?.id ? `japanflow:push-enabled:${currentUser.id}` : null;
  useEffect(() => {
    setPushEnabled(!!pushKey && localStorage.getItem(pushKey) === 'true');
    if (!pushKey || !currentUser?.id || localStorage.getItem(pushKey) !== 'true') return;
    if (!Capacitor.isNativePlatform()) return;
    // Renova o token após reiniciar o app, sem reabrir o pedido de permissão.
    void enableCosmosPush(currentUser.id).catch((error) => {
      console.error('[japanflowPush] restauração', error);
    });
  }, [currentUser?.id, pushKey]);
  const enablePush = async () => {
    if (!currentUser?.id || pushBusy) return;
    setPushBusy(true);
    try {
      await enableCosmosPush(currentUser.id);
      if (pushKey) localStorage.setItem(pushKey, 'true');
      setPushEnabled(true);
      toast.success('Notificações ativadas');
    } catch (error) {
      console.error('[japanflowPush] ativação', error);
      toast.error(error instanceof Error ? error.message : 'Falha ao ativar notificações');
    } finally {
      setPushBusy(false);
    }
  };
  const takeProofPhoto = async () => {
    if (photoBusy) return;
    setPhotoBusy(true);
    try {
      const shot = await NativeCamera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.Uri,
        quality: 82,
        allowEditing: false,
      });
      if (!shot.webPath) throw new Error('A câmera não retornou uma fotografia');
      const response = await fetch(shot.webPath);
      if (!response.ok) throw new Error('Não foi possível ler a fotografia');
      const blob = await response.blob();
      const mime = blob.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const file = new File(
        [blob],
        `notinha-${Date.now()}.${mime === 'image/png' ? 'png' : 'jpg'}`,
        { type: mime }
      );
      if (file.size > 12 * 1024 * 1024) throw new Error('Fotografia acima de 12 MB');
      setFile(file);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/cancel|cancelad|user cancelled|user canceled/i.test(message)) {
        console.error('[motoboyProof] camera', error);
        toast.error(message);
      }
    } finally {
      setPhotoBusy(false);
    }
  };
  const selected = rides.all.find((r) => r.id === selectedId) || null;
  // O snapshot pode remover ou transferir a corrida enquanto a tela de ação está aberta.
  // Não interpretar falha de rede ou carregamento como exclusão confirmada.
  useEffect(() => {
    if (
      !wasSelectedRideRemoved(
        selectedId,
        rides.all.map((ride) => ride.id),
        rides.loading || !rides.serverConfirmed,
        rides.error
      )
    )
      return;
    setSelectedId(null);
    setFile(null);
    setIncidentText('');
    if (isRideActionScreen(screen)) {
      setScreen('rides');
      toast.info('Entrega removida ou transferida. Lista atualizada.');
    }
  }, [selectedId, rides.all, rides.loading, rides.serverConfirmed, rides.error, screen]);
  const open = (r: Ride) => {
    setSelectedId(r.id);
    setScreen('detail');
  };
  const go = (next: Screen) => {
    setDrawer(false);
    setScreen(next);
  };
  const requestGps = async () => {
    if (trackingBusy) return;
    setTrackingBusy(true);
    try {
      if (Capacitor.isNativePlatform()) {
        await startLocationWatcher(
          () => setGpsState('ok'),
          (message) => {
            setGpsState('denied');
            toast.error(message);
          }
        );
        setTracking(true);
        // Estado 'ok' apenas apos a primeira posicao real recebida pelo watcher.
        if (gpsKey) localStorage.setItem(gpsKey, 'true');
        window.dispatchEvent(new Event('japanflow:gps-consent'));
        toast.success('Rastreamento ativo no dispositivo');
      } else if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          () => {
            setGpsState('ok');
            if (gpsKey) localStorage.setItem(gpsKey, 'true');
            window.dispatchEvent(new Event('japanflow:gps-consent'));
            toast.success('Localização autorizada no navegador');
          },
          () => {
            setGpsState('denied');
            toast.error('Localização não autorizada');
          },
          { enableHighAccuracy: true, timeout: 12000 }
        );
      } else {
        throw new Error('GPS não disponível neste dispositivo');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível iniciar o GPS';
      if (
        Capacitor.isNativePlatform() &&
        /plugin|segundo plano|not implemented/i.test(message) &&
        navigator.geolocation
      ) {
        navigator.geolocation.getCurrentPosition(
          () => {
            setGpsState('ok');
            setTracking(false);
            toast.warning(
              'Localização em primeiro plano autorizada. Rastreamento em segundo plano indisponível neste APK.'
            );
          },
          () => {
            setGpsState('denied');
            toast.error('Localização não autorizada. Verifique as permissões do Android.');
          },
          { enableHighAccuracy: true, timeout: 15000 }
        );
      } else {
        setGpsState('denied');
        toast.error(message);
      }
    } finally {
      setTrackingBusy(false);
    }
  };
  // Restaura o consentimento por usuário após reabrir o aplicativo.
  // O Android controla a permissão real: se revogada, exibimos status vermelho.
  useEffect(() => {
    if (!gpsKey || localStorage.getItem(gpsKey) !== 'true' || !Capacitor.isNativePlatform()) return;
    let cancelled = false;
    void startLocationWatcher(
      () => {
        if (!cancelled) {
          setGpsState('ok');
          setTracking(true);
        }
      },
      () => {
        if (!cancelled) {
          setGpsState('denied');
          setTracking(false);
        }
      }
    )
      .then(() => {
        if (!cancelled) {
          setTracking(true);
          // A confirmacao de GPS depende do callback com uma posicao real.
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTracking(false);
          setGpsState('denied');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [gpsKey]);
  const execute = async (action: () => Promise<void>, success: string, after: Screen) => {
    if (busy || !ridesReady) {
      if (!ridesReady) toast.warning('Aguarde a sincronização com o servidor.');
      return;
    }
    setBusy(true);
    try {
      await action();
      toast.success(success);
      go(after);
    } catch (e) {
      toast.error(rideOperationErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const unread = notifications.filter((n) => !n.read).length;
  const today = operationalDay;
  const todayRides = useMemo(
    () => rides.all.filter((r) => rideDay(r) === today),
    [rides.all, today]
  );
  const todayCompleted = todayRides.filter((r) => r.status === 'completed');
  const otaState = useOtaOperationalState({
    userId: web ? undefined : currentUser?.id,
    ridesConfirmed: rides.serverConfirmed && !rides.loading && !rides.error,
    openRides: rides.active.length,
    interfaceBusy: busy || photoBusy || trackingBusy || pushBusy || !!file,
    onHomeScreen: screen === 'home',
  });

  useOtaDeviceReport(web ? undefined : currentUser?.id);
  const otaProgress = useOtaAutomaticUpdate(
    web ? undefined : currentUser?.id,
    otaState.getOperationalState
  );

  useEffect(() => {
    if (web || !currentUser?.id || !rides.serverConfirmed || rides.loading || rides.error) return;
    let disposed = false;
    const check = async () => {
      if (!disposed && (await confirmOtaPilotStartup(true))) window.clearInterval(timer);
    };
    const timer = window.setInterval(() => void check(), 1000);
    void check();
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [web, currentUser?.id, rides.serverConfirmed, rides.loading, rides.error]);

  useEffect(() => {
    if (web) return;
    document.documentElement.dataset.otaReadiness = otaState.readiness;

    return () => {
      delete document.documentElement.dataset.otaReadiness;
    };
  }, [web, otaState.readiness]);

  const todayPending = todayRides.filter((r) => r.status === 'pending').sort(newestFirst);
  const todayActive = todayRides.filter((r) => r.status === 'accepted').sort(newestFirst);
  const todayRoute = rides.route.filter((r) => rideDay(r) === today);
  const dateRides = useMemo(
    () => rides.all.filter((r) => rideDay(r) === rideDate).sort(newestFirst),
    [rides.all, rideDate]
  );
  const list = useMemo(
    () => dateRides.filter((r) => filter === 'all' || r.status === filter),
    [dateRides, filter]
  );
  const bottom = (
    <nav className="jm-bottom" aria-label="Navegação inferior">
      {otaProgress !== null && (
        <div
          role="status"
          className="fixed bottom-20 left-4 right-4 z-50 rounded-lg border bg-background p-3 text-sm shadow"
        >
          Atualizando JapanFlow: {Math.round(otaProgress)}%
          <progress className="block w-full" max={100} value={otaProgress} />
        </div>
      )}
      {[
        { key: 'home' as Screen, label: 'Início', icon: Home },
        { key: 'rides' as Screen, label: 'Corridas', icon: Bike },
        { key: 'map' as Screen, label: 'Mapa', icon: Map },
        { key: 'chat' as Screen, label: 'Chat', icon: MessageCircle },
        { key: 'profile' as Screen, label: 'Perfil', icon: UserRound },
      ].map(({ key, label, icon: Icon }) => (
        <button
          type="button"
          className={screen === key ? 'jm-active' : ''}
          key={key}
          onClick={() => go(key)}
        >
          <Icon size={19} />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
  const top = (title?: string, withGps = false) => (
    <Top
      title={title}
      back={screen === 'home' ? undefined : () => go('home')}
      onBell={() => go('notifications')}
      onGps={withGps ? () => go('gps') : undefined}
      gpsStatus={gpsState}
      onHome={() => go('home')}
    />
  );
  return (
    <main className={`jm-app jm-theme-${theme}${web ? ' jm-web' : ''}`}>
      <MotoboyJourneyManager
        key={`${currentUser?.id || ''}_${operationalDay}`}
        userId={currentUser?.id || ''}
        showActions={screen === 'home' || screen === 'journey'}
        hasOpenRides={rides.pending.length > 0 || rides.active.length > 0}
        web={web}
      />
      {online && !rides.loading && !rides.serverConfirmed && (
        <p role="status" className="jm-warning">
          Sincronizando corridas com o servidor. Ações temporariamente indisponíveis.
        </p>
      )}
      {!online && screen !== 'offline' && (
        <button className="jm-offline-alert" onClick={() => go('offline')}>
          <WifiOff size={15} /> Sem conexão — toque para detalhes
        </button>
      )}
      {screen === 'home' && (
        <>
          <header className="jm-home-header">
            <button className="jm-icon" onClick={() => setDrawer(true)} aria-label="Abrir menu">
              <Menu size={21} />
            </button>
            <button
              type="button"
              className="jm-brand-button"
              onClick={() => go('home')}
              aria-label="Voltar ao início"
            >
              <Brand small />
            </button>
            <button
              type="button"
              className="jm-icon"
              onClick={() => go('gps')}
              aria-label="Status do GPS"
            >
              <MapPin size={19} />
              <span className={`jm-gps-dot jm-gps-${gpsState}`} aria-hidden="true" />
            </button>
            <button
              className="jm-icon"
              onClick={() => go('notifications')}
              aria-label="Notificações"
            >
              <Bell size={19} />
              {unread > 0 && <i className="jm-dot" />}
            </button>
          </header>
          <div className="jm-scroll jm-home-scroll">
            <div className="jm-home-welcome">
              <small>
                {new Date().toLocaleDateString('pt-BR', {
                  weekday: 'short',
                  day: '2-digit',
                  month: 'short',
                })}
              </small>
              <h1>
                Oi, {currentUser?.name?.split(' ')[0] || 'motoboy'}!{' '}
                <span aria-hidden="true">🏍️</span>
              </h1>
              <p>Acompanhe suas corridas e sua próxima entrega.</p>
            </div>
            <div className="jm-stats">
              <Tile label="Corridas hoje" value={todayRides.length} />
              <Tile label="Concluídas" value={todayCompleted.length} />
              <Tile label="Pendentes" value={todayPending.length} />
            </div>
            <div className="jm-title-line">
              <strong>Sua próxima rota</strong>
              <button onClick={() => go('map')}>
                Ver mapa <ArrowRight size={13} />
              </button>
            </div>
            <div className="jm-home-map">
              <MotoboyMap rides={todayRoute} />
            </div>
            <div className="jm-title-line">
              <strong>Em destaque</strong>
              <button onClick={() => go('rides')}>
                Todas as corridas <ArrowRight size={13} />
              </button>
            </div>
            {rides.loading ? (
              <p className="jm-muted">Sincronizando corridas…</p>
            ) : rides.error ? (
              <p role="alert" className="jm-error">
                {rides.error}
              </p>
            ) : todayActive.length || todayPending.length ? (
              <Card
                ride={todayActive[0] || todayPending[0]}
                onClick={() => open(todayActive[0] || todayPending[0])}
              />
            ) : (
              <p className="jm-empty">Nenhuma entrega atribuída no momento.</p>
            )}
            <div className="jm-title-line">
              <strong>Corridas pendentes ({todayPending.length})</strong>
              <button
                onClick={() => {
                  setFilter('pending');
                  go('rides');
                }}
              >
                Ver todas <ArrowRight size={13} />
              </button>
            </div>
            {todayPending.slice(0, 2).map((r) => (
              <Card key={r.id} ride={r} onClick={() => open(r)} />
            ))}
          </div>
          {bottom}
        </>
      )}
      {screen === 'rides' && (
        <>
          {top()}
          <div className="jm-scroll jm-page">
            <HeaderText eyebrow="SUA OPERAÇÃO" title="Minhas corridas" />
            <div className="flex items-center gap-2 flex-wrap mb-3">
              <label htmlFor="jm-ride-date" className="sr-only">
                Dia das corridas
              </label>
              <input
                id="jm-ride-date"
                type="date"
                value={rideDate}
                onChange={(event) => setRideDate(event.target.value || localDay())}
                className="min-w-0 rounded-xl border border-current/15 bg-transparent px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setRideDate(localDay())}
                className="rounded-xl border border-current/15 px-3 py-2 text-sm font-semibold"
              >
                Hoje
              </button>
            </div>
            <div className="jm-stats jm-stats-inline">
              <Tile
                label="Em execução"
                value={dateRides.filter((r) => r.status === 'accepted').length}
              />
              <Tile
                label="Pendentes"
                value={dateRides.filter((r) => r.status === 'pending').length}
              />
              <Tile
                label="Concluídas"
                value={dateRides.filter((r) => r.status === 'completed').length}
              />
            </div>
            <div className="jm-filter" role="group" aria-label="Filtrar corridas">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'pending', label: 'Pendentes' },
                  { id: 'accepted', label: 'Em execução' },
                  { id: 'completed', label: 'Concluídas' },
                ] as const
              ).map((x) => (
                <button
                  key={x.id}
                  className={filter === x.id ? 'jm-selected' : ''}
                  onClick={() => setFilter(x.id)}
                >
                  {x.label}
                </button>
              ))}
            </div>
            <p className="jm-section-caption">{list.length} corridas encontradas</p>
            {rides.error && (
              <p role="alert" className="jm-error">
                {rides.error}
              </p>
            )}
            {list.map((r) => (
              <Card key={r.id} ride={r} onClick={() => open(r)} />
            ))}
            {!list.length && <p className="jm-empty">Nenhuma corrida neste filtro.</p>}
          </div>
          {bottom}
        </>
      )}
      {screen === 'detail' && (
        <>
          {top('Detalhe da corrida')}
          <div className="jm-scroll jm-page">
            {selected ? (
              <>
                <div className="jm-badge jm-badge-out">{status(selected)}</div>
                <HeaderText
                  title={selected.clientName || 'Entrega'}
                  description={selected.description || 'Detalhes da entrega atribuída'}
                />
                <div className="jm-panel">
                  <small>TRAJETO DE ENTREGA</small>
                  <h3>
                    <MapPin size={17} /> {selected.location || 'Endereço não informado'}
                  </h3>
                  <div className="jm-action-pair">
                    <Button secondary onClick={() => go('map')}>
                      <Navigation size={16} /> Ver rota
                    </Button>
                    <Button
                      secondary
                      onClick={() =>
                        openRideNavigation(selected)
                          ? undefined
                          : toast.error('Endereço não informado')
                      }
                    >
                      <MapPin size={16} /> Abrir mapa
                    </Button>
                  </div>
                </div>
                <div className="jm-panel">
                  <small>INFORMAÇÕES DA CORRIDA</small>
                  <p>
                    <b>Número</b>
                    <span>#{selected.id.slice(0, 8).toUpperCase()}</span>
                  </p>
                  <p>
                    <b>Cliente</b>
                    <span>{selected.clientName || '—'}</span>
                  </p>
                  <p>
                    <b>Status</b>
                    <span>{status(selected)}</span>
                  </p>
                  <p>
                    <b>Designada</b>
                    <span>{date(selected.createdAt)}</span>
                  </p>
                  {selected.notes && <p className="jm-notes">{selected.notes}</p>}
                </div>
                {selected.status === 'pending' && (
                  <Button
                    disabled={busy || !ridesReady}
                    onClick={() => {
                      setSelectedId(selected.id);
                      void execute(
                        () => startRide(selected.id, currentUser!.id),
                        'Corrida iniciada',
                        'map'
                      );
                    }}
                  >
                    <Navigation size={18} /> {busy ? 'Iniciando…' : 'Iniciar corrida'}
                  </Button>
                )}
                {selected.status === 'accepted' && (
                  <Button onClick={() => go('proof')}>
                    <Camera size={18} /> Finalizar com foto da notinha
                  </Button>
                )}
                {selected.status === 'completed' && (
                  <div className="jm-panel">
                    <CheckCircle2 color="#15803d" />
                    <b>Entrega concluída</b>
                    {selected.proofUrl && (
                      <a href={selected.proofUrl} target="_blank" rel="noopener noreferrer">
                        Ver comprovante
                      </a>
                    )}
                  </div>
                )}
                {selected.status !== 'completed' && (
                  <button className="jm-link" onClick={() => go('incident')}>
                    <CircleAlert size={17} /> Reportar ocorrência
                  </button>
                )}
              </>
            ) : (
              <p className="jm-empty">
                Corrida não encontrada. Pode ter sido removida ou transferida.
              </p>
            )}
          </div>
          {bottom}
        </>
      )}
      {screen === 'map' && (
        <>
          {top('Rota de entrega', true)}
          <div className="jm-scroll jm-map-screen">
            <div className="jm-map-large">
              <MotoboyMap
                rides={
                  selected && selected.status === 'accepted'
                    ? [selected]
                    : rides.active.length
                      ? rides.active
                      : rides.route
                }
              />
            </div>
            <div
              className={`jm-map-sheet ${mapSheetCollapsed ? 'jm-map-sheet-collapsed' : ''}`}
              onTouchStart={(event) => setSheetTouchY(event.touches[0]?.clientY ?? null)}
              onTouchEnd={(event) => {
                if (sheetTouchY === null) return;
                const delta = (event.changedTouches[0]?.clientY ?? sheetTouchY) - sheetTouchY;
                if (Math.abs(delta) > 55) setMapSheetCollapsed(delta > 0);
                setSheetTouchY(null);
              }}
            >
              <button
                className="jm-sheet-handle"
                type="button"
                aria-expanded={!mapSheetCollapsed}
                aria-label={
                  mapSheetCollapsed ? 'Expandir painel de entregas' : 'Recolher painel de entregas'
                }
                onClick={() => setMapSheetCollapsed((v) => !v)}
              >
                <span />
                <small>{mapSheetCollapsed ? 'Mostrar entregas' : 'Recolher entregas'}</small>
              </button>
              {!mapSheetCollapsed && (
                <>
                  <small>PRÓXIMA PARADA · {rides.route.length} ENTREGA(S)</small>
                  <h2>
                    {selected?.clientName ||
                      rides.active[0]?.clientName ||
                      rides.pending[0]?.clientName ||
                      'Nenhuma rota ativa'}
                  </h2>
                  <p>
                    <MapPin size={15} />
                    {selected?.location ||
                      rides.active[0]?.location ||
                      rides.pending[0]?.location ||
                      'Aguardando uma entrega atribuída'}
                  </p>

                  <div className="jm-action-pair">
                    <Button
                      secondary
                      onClick={() => {
                        const r = selected || rides.active[0] || rides.pending[0];
                        if (r) open(r);
                        else go('rides');
                      }}
                    >
                      Ver corrida
                    </Button>
                    <Button
                      onClick={() => {
                        const r = selected || rides.active[0] || rides.pending[0];
                        if (!openRideNavigation(r)) toast.error('Não há endereço disponível');
                      }}
                    >
                      <Navigation size={17} /> Navegar
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
          {bottom}
        </>
      )}
      {screen === 'proof' && (
        <>
          {top('Comprovante')}
          <div className="jm-scroll jm-page">
            <HeaderText eyebrow="ETAPA FINAL" title="Comprovante de entrega" />
            {web ? (
              <label className="jm-photo-zone">
                <Camera size={34} />
                {preview ? (
                  <img src={preview} alt="Comprovante capturado" />
                ) : (
                  <b>Tirar foto da notinha</b>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  aria-label="Foto da notinha"
                  disabled={busy}
                  onChange={(event) => {
                    const image = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (!image) return;
                    if (
                      !/^image\/(jpeg|png|webp)$/.test(image.type) ||
                      image.size === 0 ||
                      image.size > 12 * 1024 * 1024
                    ) {
                      toast.error('Selecione uma imagem JPG, PNG ou WebP de até 12 MB.');
                      return;
                    }
                    setFile(image);
                  }}
                />
              </label>
            ) : (
              <button
                type="button"
                className="jm-photo-zone"
                onClick={() => void takeProofPhoto()}
                disabled={photoBusy || busy}
                aria-label="Tirar foto do comprovante"
              >
                <Camera size={34} />
                {preview ? (
                  <img src={preview} alt="Comprovante capturado" />
                ) : (
                  <b>Tirar foto da notinha</b>
                )}
              </button>
            )}
            <Button
              disabled={
                !selected ||
                selected.status !== 'accepted' ||
                !file ||
                busy ||
                photoBusy ||
                !ridesReady
              }
              onClick={() =>
                selected &&
                file &&
                execute(
                  () => finishRide(selected.id, currentUser!.id, file),
                  'Comprovante registrado',
                  'success'
                )
              }
            >
              <Check size={18} />
              {busy ? 'Enviando foto…' : 'Confirmar entrega'}
            </Button>
          </div>
        </>
      )}
      {screen === 'success' && (
        <>
          {top('Entrega finalizada')}
          <div className="jm-success">
            <span className="jm-success-icon">
              <Check size={48} />
            </span>
            <small>ENTREGA REGISTRADA</small>
            <h1>Boa entrega!</h1>
            <p>A corrida foi concluída e o comprovante registrado no sistema.</p>
            <div className="jm-panel">
              <p>
                <b>Corrida</b>
                <span>#{selected?.id.slice(0, 8).toUpperCase()}</span>
              </p>
              <p>
                <b>Cliente</b>
                <span>{selected?.clientName || '—'}</span>
              </p>
            </div>
          </div>
          <div className="jm-fixed-action">
            <Button
              onClick={() => {
                setSelectedId(null);
                setFile(null);
                go('home');
              }}
            >
              Voltar ao início <ArrowRight size={17} />
            </Button>
          </div>
        </>
      )}
      {screen === 'chat' && (
        <>
          {top('Mensagens')}
          <div className="jm-scroll jm-chat-wrap">
            <div className="jm-chat-intro">
              <strong>Conversas da equipe</strong>
              <span>Mensagens sincronizadas com o JapanFlow Web</span>
            </div>
            <ChatPage initialTab="contacts" />
          </div>
          {bottom}
        </>
      )}
      {screen === 'notifications' && (
        <>
          {top('Notificações')}
          <div className="jm-scroll jm-page">
            <HeaderText
              title="Notificações"
              description="Atualizações importantes para sua operação."
            />
            {notifications.length ? (
              notifications.slice(0, 60).map((n) => (
                <button
                  key={n.id}
                  className={`jm-notification ${n.read ? '' : 'jm-unread'}`}
                  onClick={() => {
                    markNotificationRead(n.id);
                    go('rides');
                  }}
                >
                  <span className="jm-notif-icon">
                    <Bell size={17} />
                  </span>
                  <div>
                    <b>{n.message || 'Atualização do sistema'}</b>
                    <small>{n.timestamp ? date(n.timestamp) : 'JapanFlow'}</small>
                  </div>
                  {!n.read && <i />}
                </button>
              ))
            ) : (
              <p className="jm-empty">Nenhuma notificação no momento.</p>
            )}
          </div>
          {bottom}
        </>
      )}
      {screen === 'history' && (
        <>
          {top('Histórico')}
          <div className="jm-scroll jm-page">
            <HeaderText
              eyebrow="REGISTROS"
              title="Histórico"
              description="Consulte suas corridas concluídas."
            />
            <div className="jm-stats jm-stats-inline jm-history-stats">
              <Tile label="Corridas concluídas" value={rides.completed.length} />
            </div>
            {rides.history.map((r) => (
              <Card ride={r} key={r.id} onClick={() => open(r)} />
            ))}
            {!rides.completed.length && (
              <p className="jm-empty">Você ainda não possui corridas concluídas.</p>
            )}
          </div>
          {bottom}
        </>
      )}
      {screen === 'journey' && (
        <>
          {top('Minha jornada')}
          <div className="jm-scroll jm-page">
            <HeaderText
              eyebrow="MINHA OPERAÇÃO"
              title="Minha jornada"
              description="Resumo das corridas registradas na sua conta."
            />
            <div className="jm-stats jm-stats-inline">
              <Tile label="Em andamento" value={rides.active.length} />
              <Tile label="Pendentes" value={rides.pending.length} />
              <Tile label="Entregues" value={rides.completed.length} />
            </div>
            <div className="jm-panel">
              <h3>Atividade registrada</h3>
              {rides.activity.slice(0, 30).map((r) => (
                <button className="jm-timeline-item" key={r.id} onClick={() => open(r)}>
                  <span
                    className={`jm-timeline-bullet ${r.status === 'completed' ? 'jm-done' : ''}`}
                  />
                  <div>
                    <b>{r.clientName || 'Corrida'}</b>
                    <small>
                      {status(r)} • {date(r.completedAt || r.acceptedAt || r.createdAt)}
                    </small>
                  </div>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
            <p className="jm-warning">
              O registro de ponto e os horários oficiais da jornada serão integrados separadamente.
              Este painel mostra apenas a atividade das corridas.
            </p>
          </div>
          {bottom}
        </>
      )}
      {screen === 'incident' && (
        <>
          {top('Ocorrência')}
          <div className="jm-scroll jm-page">
            <HeaderText
              eyebrow="SUPORTE OPERACIONAL"
              title="Reportar ocorrência"
              description="Registre um problema para que a equipe visualize nas observações da corrida."
            />
            <div className="jm-panel">
              <label htmlFor="jm-incident-type">Tipo de ocorrência</label>
              <select
                id="jm-incident-type"
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value)}
              >
                <option>Cliente ausente</option>
                <option>Endereço incorreto</option>
                <option>Atraso</option>
                <option>Problema com o veículo</option>
                <option>Outro</option>
              </select>
              <label htmlFor="jm-incident-text">O que aconteceu?</label>
              <textarea
                id="jm-incident-text"
                maxLength={1000}
                rows={6}
                placeholder="Descreva o problema para a equipe…"
                value={incidentText}
                onChange={(e) => setIncidentText(e.target.value)}
              />
            </div>
            <Button
              disabled={!selected || busy || !ridesReady || incidentText.trim().length < 10}
              onClick={() =>
                selected &&
                execute(
                  () =>
                    reportRideOccurrence(selected.id, currentUser!.id, incidentType, incidentText),
                  'Ocorrência registrada',
                  'detail'
                )
              }
            >
              <Send size={17} />
              {busy ? 'Enviando…' : 'Enviar ocorrência'}
            </Button>
          </div>
        </>
      )}
      {screen === 'profile' && (
        <>
          {top(undefined, true)}
          <div className="jm-scroll jm-page">
            <HeaderText eyebrow="MINHA CONTA" title="Meu perfil" />
            <div className="jm-profile-hero">
              <span>
                {(currentUser?.name || 'JF')
                  .split(' ')
                  .map((x) => x[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </span>
              <b>{currentUser?.name}</b>
              <small>{currentUser?.function || 'Equipe JapanFlow'}</small>
            </div>
            <div className="jm-stats jm-stats-inline">
              <Tile label="Concluídas" value={rides.completed.length} />
              <Tile label="Em aberto" value={rides.route.length} />
            </div>
            <div className="jm-panel jm-settings">
              {(
                [
                  { label: 'Minha jornada', to: 'journey' },
                  { label: 'Histórico de corridas', to: 'history' },
                  { label: 'Notificações', to: 'notifications' },
                ] as const
              ).map((x) => (
                <button key={x.to} onClick={() => go(x.to)}>
                  {x.label}
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
            {Capacitor.isNativePlatform() && !pushEnabled && (
              <Button secondary disabled={pushBusy} onClick={() => void enablePush()}>
                <Bell size={17} /> {pushBusy ? 'Ativando…' : 'Ativar notificações'}
              </Button>
            )}
            <div className="jm-version-panel">
              {web ? <span>JapanFlow Mobile Web</span> : <VersionInfo withCheck />}
            </div>
            <Button
              secondary
              onClick={async () => {
                if (!web && currentUser?.id) {
                  try {
                    await disableCosmosPush(currentUser.id);
                  } catch (error) {
                    console.warn('[japanflowPush] logout', error);
                  }
                  localStorage.removeItem(`japanflow:push-enabled:${currentUser.id}`);
                }
                await logout();
                navigate(web ? mobileWebHomePath : '/login', { replace: true });
              }}
            >
              <LogOut size={17} /> Sair da conta
            </Button>
          </div>
          {bottom}
        </>
      )}
      {screen === 'offline' && (
        <>
          {top('Sem conexão')}
          <div className="jm-state">
            <WifiOff size={45} />
            <h1>{online ? 'Conexão restabelecida' : 'Você está offline'}</h1>
            <p>
              Não é possível iniciar ou finalizar corridas sem confirmar as alterações com o
              servidor.
            </p>
            <Button onClick={() => (online ? go('home') : window.location.reload())}>
              <RefreshCw size={17} /> {online ? 'Voltar ao início' : 'Tentar novamente'}
            </Button>
          </div>
        </>
      )}
      {screen === 'gps' && (
        <>
          {top('GPS')}
          <div className="jm-state">
            <MapPin size={47} className="jm-red" />
            <h1>Localização do motoboy</h1>
            <p>
              Para acompanhar sua jornada e o mapa, o JapanFlow precisa acessar a localização
              durante o uso do aplicativo.
            </p>
            <div className="jm-panel">
              <b>
                Localização{' '}
                {gpsState === 'ok'
                  ? 'autorizada'
                  : gpsState === 'denied'
                    ? 'não autorizada'
                    : 'não verificada'}
              </b>
              <small>
                {tracking
                  ? 'Rastreamento ativo, inclusive em segundo plano. Uma notificação Android permanece visível.'
                  : web
                    ? 'No navegador, o GPS registra durante a jornada com a página visível e a localização autorizada.'
                    : 'O rastreamento só inicia após sua autorização.'}
              </small>
            </div>
            {!tracking && (
              <Button onClick={requestGps} disabled={trackingBusy}>
                <MapPin size={17} /> {trackingBusy ? 'Solicitando acesso…' : 'Ativar localização'}
              </Button>
            )}
          </div>
        </>
      )}
      {drawerMounted && (
        <div
          className={`jm-drawer-overlay ${drawer ? 'jm-drawer-open' : 'jm-drawer-closing'}`}
          onClick={() => setDrawer(false)}
        >
          <aside
            className="jm-drawer"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            aria-hidden={!drawer}
          >
            <div className="jm-drawer-head">
              <Brand />
              <button aria-label="Fechar menu" onClick={() => setDrawer(false)}>
                <X />
              </button>
            </div>
            <p className="jm-eyebrow">PRINCIPAL</p>
            {(
              [
                { label: 'Início', to: 'home', icon: Home },
                { label: 'Minhas corridas', to: 'rides', icon: Bike },
                { label: 'Mapa de rotas', to: 'map', icon: Map },
                { label: 'Minha jornada', to: 'journey', icon: Clock3 },
                { label: 'Chat interno', to: 'chat', icon: MessageCircle },
                { label: 'Notificações', to: 'notifications', icon: Bell },
                { label: 'Histórico', to: 'history', icon: History },
                { label: 'Ocorrências', to: 'incident', icon: CircleAlert },
                { label: 'Meu perfil', to: 'profile', icon: UserRound },
              ] as const
            ).map(({ label, to, icon: Icon }) => (
              <button
                className={screen === to ? 'jm-drawer-selected' : ''}
                key={to}
                onClick={() => {
                  if (to === 'incident' && !selected) {
                    toast('Selecione uma corrida primeiro');
                    go('rides');
                  } else go(to);
                }}
              >
                <Icon size={18} />
                {label}
                <ChevronRight size={15} />
              </button>
            ))}
            <div className="jm-theme-settings">
              <label htmlFor="jm-theme-select">
                <Palette size={16} /> Aparência
              </label>
              <select
                id="jm-theme-select"
                value={theme}
                onChange={(e) =>
                  setTheme(e.target.value as 'light' | 'dark' | 'mono-light' | 'mono-dark')
                }
              >
                <option value="light">Claro</option>
                <option value="dark">Escuro</option>
                <option value="mono-light">Monocromático claro</option>
                <option value="mono-dark">Monocromático escuro</option>
              </select>
            </div>
            <div className="jm-drawer-footer">
              <span className="jm-avatar">{currentUser?.name?.[0] || 'J'}</span>
              <div>
                <b>{currentUser?.name}</b>
                <small>{currentUser?.function || 'JapanFlow'}</small>
              </div>
              <button
                onClick={async () => {
                  await logout();
                  navigate(web ? mobileWebHomePath : '/login', { replace: true });
                }}
                aria-label="Sair"
              >
                <LogOut size={19} />
              </button>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
