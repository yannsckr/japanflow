import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { completedHistory, newestActivityFirst } from './rideSyncPolicy';

export type Ride = {
  id: string;
  assignedTo: string;
  clientName: string;
  location: string;
  description: string;
  status: string;
  createdAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
  scheduledFor: string | null;
  routeId: string | null;
  routeOrder: number | null;
  destinationPlaceId: string | null;
  destinationLat: number | null;
  destinationLng: number | null;
  rideValue: number;
  proofUrl: string | null;
  notes: string | null;
  taskId: string | null;
};
const timeString = (value: unknown): string | null => {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function')
    return value.toDate().toISOString();
  return null;
};
export function useMotoboyRides(userId?: string) {
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [serverConfirmed, setServerConfirmed] = useState(false);
  const [lastServerSyncAt, setLastServerSyncAt] = useState<number | null>(null);
  useEffect(() => {
    if (!userId) {
      setRides([]);
      setLoading(false);
      setServerConfirmed(false);
      setLastServerSyncAt(null);
      return;
    }
    setLoading(true);
    setRides([]);
    setError(null);
    setServerConfirmed(false);
    setLastServerSyncAt(null);
    return onSnapshot(
      query(collection(db, 'motoboy_assignments'), where('assigned_to', '==', userId)),
      { includeMetadataChanges: true },
      (snapshot) => {
        const confirmed = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
        setServerConfirmed(confirmed);
        if (confirmed) setLastServerSyncAt(Date.now());
        setError(null);
        setRides(
          snapshot.docs.map((record) => {
            const data = record.data();
            return {
              id: record.id,
              assignedTo: String(data.assigned_to || ''),
              clientName: String(data.client_name || ''),
              location: String(data.location || ''),
              description: String(data.description || ''),
              status: String(data.status || 'pending'),
              createdAt: timeString(data.created_at) || '',
              acceptedAt: timeString(data.accepted_at),
              completedAt: timeString(data.completed_at),
              scheduledFor: timeString(data.scheduled_for),
              routeId: typeof data.route_id === 'string' ? data.route_id : null,
              routeOrder: typeof data.route_order === 'number' ? data.route_order : null,
              destinationPlaceId:
                typeof data.destination_place_id === 'string' ? data.destination_place_id : null,
              destinationLat:
                typeof data.destination_lat === 'number' ? data.destination_lat : null,
              destinationLng:
                typeof data.destination_lng === 'number' ? data.destination_lng : null,
              rideValue: Number(data.ride_value || 0),
              proofUrl: typeof data.proof_url === 'string' ? data.proof_url : null,
              notes: typeof data.notes === 'string' ? data.notes : null,
              taskId: typeof data.task_id === 'string' ? data.task_id : null,
            };
          })
        );
        setLoading(false);
      },
      (reason) => {
        console.error('Corridas motoboy:', reason);
        setError('Não foi possível sincronizar corridas.');
        setServerConfirmed(false);
        setLoading(false);
      }
    );
  }, [userId]);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const grouped = useMemo(() => {
    const sorted = [...rides].sort(
      (a, b) =>
        (a.routeOrder ?? 9999) - (b.routeOrder ?? 9999) ||
        (a.scheduledFor || a.createdAt).localeCompare(b.scheduledFor || b.createdAt)
    );
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(clock));
    const available = (r: Ride) => {
      if (!r.scheduledFor) return true;
      if (/^\d{4}-\d{2}-\d{2}$/.test(r.scheduledFor)) return r.scheduledFor <= today;
      const parsed = new Date(r.scheduledFor);
      return (
        Number.isFinite(parsed.getTime()) &&
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'America/Sao_Paulo',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(parsed) <= today
      );
    };
    return {
      all: sorted.filter((r) => r.status !== 'backlog'),
      pending: sorted.filter((r) => r.status === 'pending' && available(r)),
      active: sorted.filter((r) => r.status === 'accepted' && available(r)),
      scheduled: sorted.filter((r) => r.status === 'pending_approval'),
      completed: sorted.filter((r) => r.status === 'completed'),
      history: completedHistory(sorted),
      activity: newestActivityFirst(sorted.filter((r) => r.status !== 'backlog')),
      route: sorted.filter((r) => ['pending', 'accepted'].includes(r.status) && available(r)),
    };
  }, [rides, clock]);
  return { ...grouped, loading, error, serverConfirmed, lastServerSyncAt };
}
