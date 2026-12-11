/**
 * A tiny event bus for linked views: the map, bar charts, a timeline or your
 * own chart library share four kinds of state. Every emit carries a source,
 * so a view can ignore its own echoes.
 */
export interface LinkState {
  /** Clicked / chosen item key, or null. */
  selection: string | null;
  /** Hovered or focused item key, or null. */
  highlight: string | null;
  /** Keys kept by a filter, or null for no filter. */
  filter: string[] | null;
  /** Time range, or null for all time. */
  time: [number, number] | null;
}

export type LinkEvent = keyof LinkState;
type Handler<K extends LinkEvent> = (value: LinkState[K], source: string) => void;

export interface LinkBus {
  get<K extends LinkEvent>(type: K): LinkState[K];
  emit<K extends LinkEvent>(type: K, value: LinkState[K], source: string): void;
  on<K extends LinkEvent>(type: K, handler: Handler<K>): () => void;
  /** Remove every handler. */
  clear(): void;
}

const same = (a: unknown, b: unknown) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b);

export function createLinkBus(initial: Partial<LinkState> = {}): LinkBus {
  const state: LinkState = { selection: null, highlight: null, filter: null, time: null, ...initial };
  const handlers: { [K in LinkEvent]: Set<Handler<K>> } = { selection: new Set(), highlight: new Set(), filter: new Set(), time: new Set() };
  return {
    get: (type) => state[type],
    emit(type, value, source) {
      if (same(state[type], value)) return;
      state[type] = value;
      for (const h of [...handlers[type]]) (h as Handler<typeof type>)(value, source);
    },
    on(type, handler) {
      (handlers[type] as Set<typeof handler>).add(handler);
      return () => (handlers[type] as Set<typeof handler>).delete(handler);
    },
    clear() {
      for (const k of Object.keys(handlers) as LinkEvent[]) handlers[k].clear();
    },
  };
}
