// Reaproveita os mesmos chunks de React.lazy, sem montar a página antecipadamente.
const loaders: Record<string, () => Promise<unknown>> = {
  '/admin': () => import('@/pages/AdminPage'),
  '/admin/monitor': () => import('@/pages/AdminMonitorPage'),
  '/board': () => import('@/pages/EmployeeBoardPage'),
  '/chat': () => import('@/pages/ChatPage'),
  '/referencias': () => import('@/pages/ReferencesPage'),
  '/corporate': () => import('@/pages/CorporateToolsPage'),
  '/departmental': () => import('@/pages/DepartmentalPage'),
  '/departmental/motoboys/mapa': () => import('@/pages/MotoboyTrackingPage'),
  '/financial': () => import('@/pages/FinancialPage'),
  '/corridas': () => import('@/pages/CorridasPage'),
  '/time-reports': () => import('@/pages/TimeReportsPage'),
  '/tracking': () => import('@/pages/TaskTrackingPage'),
  '/awards': () => import('@/pages/AwardsPage'),
  '/pedido-compras': () => import('@/pages/PedidoComprasPage'),
  '/encomendas-balcao': () => import('@/pages/CounterOrdersPage'),
  '/inventario': () => import('@/pages/InventoryPage'),
  '/profile': () => import('@/pages/ProfilePage'),
  '/admin/backfill-images': () => import('@/pages/AdminBackfillImagesPage'),
  '/documentos': () => import('@/pages/SharedDocsPage'),
  '/politicas-internas': () => import('@/pages/InternalPoliciesPage'),
  '/historico-conversas': () => import('@/pages/ChatHistoryPage'),
  '/gas': () => import('@/pages/GASPage'),
  '/sentinel': () => import('@/pages/SentinelPage'),
  '/backlog': () => import('@/pages/BacklogPage'),
  '/ti/japanflow-releases': () => import('@/pages/JapanFlowReleasesPage'),
  '/ti/cosmos-releases': () => import('@/pages/JapanFlowReleasesPage'),
};
const warmed = new Set<string>();
let timer: number | undefined;
let pending = '';
export function cancelRoutePreload(path: string) {
  if (pending !== path) return;
  window.clearTimeout(timer);
  timer = undefined;
  pending = '';
}
export function scheduleRoutePreload(path: string) {
  if (!Object.prototype.hasOwnProperty.call(loaders, path) || warmed.has(path)) return;
  const net = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection;
  if (net?.saveData || /2g/.test(net?.effectiveType || '')) return;
  if (pending === path) return;
  window.clearTimeout(timer);
  pending = path;
  timer = window.setTimeout(() => {
    pending = '';
    timer = undefined;
    warmed.add(path);
    void loaders[path]().catch(() => warmed.delete(path));
  }, 100);
}
