import type { GridCell, PositionMetrics, WorkerRequest, WorkerResponse } from './protocol.ts';

/** O mínimo de `Worker` que o cliente usa (permite um falso nos testes). */
export interface WorkerLike {
  onmessage: ((ev: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((ev: ErrorEvent) => void) | null;
  postMessage(m: WorkerRequest): void;
  terminate(): void;
}

/** Fila "o último vence". Lugares mostrados lado a lado usam filas próprias, senão um cancela o outro. */
type Lane = Exclude<WorkerRequest['type'], 'init'> | `position:${string}`;
interface Pending {
  readonly lane: Lane;
  readonly resolve: (v: unknown) => void;
  readonly reject: (e: Error) => void;
  readonly onProgress?: (d: number, t: number) => void;
}

export const CANCELLED = 'cancelado';
const MAX_RESTARTS = 3;

const defaultFactory = (): WorkerLike =>
  new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike;

/**
 * Cliente do worker de análise (auditoria GAP-07, 2026-12-19):
 *  - "último vence" POR TIPO de operação (position, grid, batch): um pedido novo só cancela os pendentes do
 *    mesmo tipo. Antes, qualquer pedido cancelava todos, e o heatmap e as métricas da recomendação se anulavam.
 *  - Erro do worker depois da inicialização rejeita todos os pendentes (antes ficavam pendurados para sempre).
 *  - Worker que falha é recriado no próximo pedido, até MAX_RESTARTS vezes.
 *  - dispose() rejeita tudo e impede novos pedidos.
 */
export class AnalysisClient {
  private worker: WorkerLike | null = null;
  private ready: Promise<void> | null = null;
  private job = 0;
  private restarts = 0;
  private disposed = false;
  private readonly pending = new Map<number, Pending>();

  constructor(private readonly pack: unknown, private readonly factory: () => WorkerLike = defaultFactory) {
    this.start().catch(() => { /* o erro reaparece no primeiro pedido */ });
  }

  private start(): Promise<void> {
    const p = new Promise<void>((resolve, reject) => {
      let w: WorkerLike;
      try {
        w = this.factory();
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)));
        return;
      }
      this.worker = w;
      let initialized = false;
      w.onmessage = (ev) => {
        const m = ev.data;
        if (m.type === 'ready') { initialized = true; resolve(); return; }
        if (m.type === 'progress') { this.pending.get(m.job)?.onProgress?.(m.done, m.total); return; }
        if (m.type === 'error' && m.job === null) {
          if (!initialized) reject(new Error(m.message));
          else this.failAll(new Error(m.message));
          return;
        }
        const p = m.job === null ? undefined : this.pending.get(m.job);
        if (!p) return; // resposta de um pedido já cancelado
        this.pending.delete(m.job!);
        if (m.type === 'error') p.reject(new Error(m.message));
        else if (m.type === 'position') p.resolve(m.result);
        else if (m.type === 'grid') p.resolve(m.cells);
        else if (m.type === 'batch') p.resolve(m.results);
      };
      w.onerror = (e) => {
        const err = new Error(e?.message || 'falha no worker de análise');
        if (!initialized) reject(err);
        this.crash(w, err);
      };
      w.postMessage({ type: 'init', pack: this.pack });
    });
    // falha na criação ou na inicialização: limpa o estado para que o próximo pedido tente de novo
    this.ready = p.catch((e: Error) => {
      if (this.ready === guarded) {
        try { this.worker?.terminate(); } catch { /* já encerrado */ }
        this.worker = null;
        this.ready = null;
      }
      throw e;
    });
    const guarded = this.ready;
    return guarded;
  }

  /** Derruba o worker atual, rejeita pendentes e deixa o próximo pedido recriá-lo. */
  private crash(w: WorkerLike, err: Error) {
    if (this.worker !== w) return;
    try { w.terminate(); } catch { /* já encerrado */ }
    this.worker = null;
    this.ready = null;
    this.failAll(err);
  }

  private failAll(err: Error) {
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }

  private ensureReady(): Promise<void> {
    if (this.disposed) return Promise.reject(new Error('encerrado'));
    if (this.ready && this.worker) return this.ready;
    if (this.restarts >= MAX_RESTARTS) return Promise.reject(new Error('o worker de análise falhou repetidamente; recarregue a página'));
    this.restarts++;
    return this.start();
  }

  private request<T>(lane: Lane, build: (job: number) => WorkerRequest, onProgress?: (d: number, t: number) => void): Promise<T> {
    // o número do job é reservado já, para que a ordem "último vence" siga a ordem das chamadas
    const job = ++this.job;
    for (const [id, p] of this.pending) {
      if (p.lane === lane && id < job) { p.reject(new Error(CANCELLED)); this.pending.delete(id); }
    }
    return new Promise<T>((resolve, reject) => {
      this.pending.set(job, { lane, resolve: resolve as (v: unknown) => void, reject, ...(onProgress ? { onProgress } : {}) });
      this.ensureReady().then(
        () => {
          if (!this.pending.has(job)) return; // cancelado enquanto inicializava
          this.worker?.postMessage(build(job));
        },
        (e: Error) => { if (this.pending.delete(job)) reject(e); },
      );
    });
  }

  position(args: Omit<Extract<WorkerRequest, { type: 'position' }>, 'type' | 'job'>, slot?: string): Promise<PositionMetrics> {
    return this.request(slot ? `position:${slot}` : 'position', (job) => ({ type: 'position', job, ...args }));
  }

  grid(metric: 'visibility' | 'shade', whenLocal: string | null, onProgress?: (d: number, t: number) => void): Promise<GridCell[]> {
    return this.request('grid', (job) => ({ type: 'grid', job, metric, whenLocal }), onProgress);
  }

  batch(positionIds: readonly string[], whenLocal: string | null): Promise<PositionMetrics[]> {
    return this.request('batch', (job) => ({ type: 'batch', job, positionIds, whenLocal }));
  }

  /** Quantos pedidos aguardam resposta (para testes e diagnóstico). */
  get pendingCount(): number { return this.pending.size; }

  dispose() {
    this.disposed = true;
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.failAll(new Error('encerrado'));
  }
}
