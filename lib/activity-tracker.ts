import { PROTOCOL_NETWORK } from '@shared/relic.mjs';

export type ActivityCategory =
  | 'onboarding'
  | 'security'
  | 'transfer'
  | 'vault'
  | 'relic'
  | 'navigation';

export type ActivityStatus = 'initiated' | 'success' | 'failed' | 'blocked';

export interface ClientActivityInput {
  eventType: string;
  category: ActivityCategory;
  actorAddress?: string;
  actorUsername?: string;
  counterpartyAddress?: string;
  asset?: string;
  amountBaseUnits?: string;
  txSignature?: string;
  relicId?: string;
  status?: ActivityStatus;
  isOnline?: boolean;
  metadata?: Record<string, unknown>;
}

interface QueuedActivityEvent extends ClientActivityInput {
  status: ActivityStatus;
  network: string;
  devicePlatform: string;
  sessionId: string;
  createdAt: number;
}

const ACTIVITY_QUEUE_KEY = 'relic:sol:activity_queue:v1';
const SESSION_ID_KEY = 'relic:sol:activity_sid:v1';

function getSessionId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    let sid = sessionStorage.getItem(SESSION_ID_KEY);
    if (!sid) {
      sid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(SESSION_ID_KEY, sid);
    }
    return sid;
  } catch {
    return 'ephemeral';
  }
}

function getDevicePlatform(): string {
  if (typeof window === 'undefined') return 'server';
  const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
  if (standalone) return 'mobile-pwa';
  return window.innerWidth < 768 ? 'mobile-web' : 'desktop-web';
}

function readQueue(): QueuedActivityEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ACTIVITY_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedActivityEvent[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedActivityEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ACTIVITY_QUEUE_KEY, JSON.stringify(items.slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function flushActivityQueue(): Promise<void> {
  if (typeof window === 'undefined' || !navigator.onLine) return;
  const queued = readQueue();
  if (queued.length === 0) return;

  try {
    const res = await fetch('/api/activity', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: queued.slice(0, 40) }),
    });
    if (res.ok) {
      writeQueue(queued.slice(40));
    }
  } catch {
    // Retry next online tick
  }
}

export function trackActivity(input: ClientActivityInput): void {
  if (typeof window === 'undefined') return;

  const event: QueuedActivityEvent = {
    ...input,
    status: input.status || 'success',
    asset: input.asset || 'SOL',
    network: PROTOCOL_NETWORK,
    isOnline: typeof input.isOnline === 'boolean' ? input.isOnline : navigator.onLine,
    devicePlatform: getDevicePlatform(),
    sessionId: getSessionId(),
    createdAt: Date.now(),
  };

  if (!navigator.onLine) {
    const queue = readQueue();
    queue.push(event);
    writeQueue(queue);
    return;
  }

  void fetch('/api/activity', {
    method: 'POST',
    cache: 'no-store',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events: [event] }),
  })
    .then((res) => {
      if (!res.ok) {
        const queue = readQueue();
        queue.push(event);
        writeQueue(queue);
      }
    })
    .catch(() => {
      const queue = readQueue();
      queue.push(event);
      writeQueue(queue);
    });
}
