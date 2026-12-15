import { HandMetal } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { useApp } from '@/contexts/AppContext';
import { isJulio } from '@/lib/taskAudience';
import { SECTOR_LABELS, Sector } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface SectorTasksListProps {
  userId: string;
}

const PRIORITY_STYLES = {
  high: 'bg-destructive/10 text-destructive border-destructive/20',
  medium: 'bg-warning/10 text-warning border-warning/20',
  low: 'bg-muted text-muted-foreground border-border',
};

const SectorTasksList = ({ userId }: SectorTasksListProps) => {
  const { users, currentUser, operationalTasks, claimSectorTask } = useApp();
  const user = users.find((item) => item.id === userId);
  const key = `jf:sector-tasks:hidden:${userId}`;
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setHidden(!hidden);
    try {
      localStorage.setItem(key, String(!hidden));
    } catch {
      /* unavailable */
    }
  };

  if (!user || !currentUser || currentUser.id !== userId || !isJulio(currentUser)) return null;

  const sectorTasks = operationalTasks.filter(
    (task) =>
      task.sector &&
      task.sector === 'expedicao' &&
      task.status !== 'done' &&
      !task.assigneeId &&
      !(task.assigneeIds || []).length &&
      !(task.claimedByIds || []).includes(user.id) &&
      !(task as typeof task & { archivedAt?: string }).archivedAt
  );

  const handleClaim = async (taskId: string) => {
    try {
      await claimSectorTask(taskId);
      toast.success('Tarefa resgatada');
    } catch {
      toast.error('Não foi possível resgatar a tarefa');
    }
  };

  return (
    <section className="jf-surface overflow-hidden p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <HandMetal className="h-4 w-4" />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-foreground">Tarefas do setor</h3>
            <p className="text-[11px] text-muted-foreground">
              {sectorTasks.length} disponíve{sectorTasks.length === 1 ? 'l' : 'is'} para resgate
            </p>
          </div>
        </div>
        <Button type="button" size="sm" variant="outline" aria-expanded={!hidden} onClick={toggle}>
          {hidden ? 'Mostrar tarefas' : 'Ocultar tarefas'}
        </Button>
      </div>

      <div className="space-y-2" hidden={hidden}>
        {sectorTasks.length === 0 && (
          <p className="text-xs text-muted-foreground">Nenhuma tarefa disponível.</p>
        )}
        {sectorTasks.map((task) => (
          <div
            key={task.id}
            className="jf-glass-block jf-block jf-interactive flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/15 p-3 hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-medium text-foreground">{task.title}</p>

                {task.sector && (
                  <Badge variant="outline" className="rounded-lg text-[10px]">
                    {SECTOR_LABELS[task.sector as Sector]}
                  </Badge>
                )}

                <Badge
                  variant="outline"
                  className={`rounded-lg text-[10px] ${PRIORITY_STYLES[task.priority]}`}
                >
                  {task.priority === 'high'
                    ? 'Alta'
                    : task.priority === 'medium'
                      ? 'Média'
                      : 'Baixa'}
                </Badge>
              </div>

              {task.description && (
                <p className="mt-1 truncate text-xs text-muted-foreground">{task.description}</p>
              )}
            </div>

            <Button
              size="sm"
              onClick={() => void handleClaim(task.id)}
              className="h-9 shrink-0 rounded-xl"
            >
              Resgatar
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
};

export default SectorTasksList;
