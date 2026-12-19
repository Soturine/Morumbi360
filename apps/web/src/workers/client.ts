import type { GridCell, PositionMetrics, WorkerRequest, WorkerResponse } from './protocol.ts';

/** Cliente do worker de análise com jobs cancelados por substituição (último vence). */
export class AnalysisClient {
  private worker: Worker | null = null;
  private job = 0;
  private ready: Promise<void>;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; onProgress?: (d: number, t: number) => void }>();

  constructor(pack: unknown) {
    this.ready = new Promise((resolve, reject) => {
      try {
        this.worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)));
        return;
      }
      this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        const m = ev.data;
        if (m.type === 'ready') { resolve(); return; }
        if (m.type === 'progress') { this.pending.get(m.job)?.onProgress?.(m.done, m.total); return; }
        const job = m.type === 'error' ? m.job : m.job;
        if (job === null) { reject(new Error(m.type === 'error' ? m.message : 'erro')); return; }
        const p = this.pending.get(job);
        if (!p) return;
        this.pending.delete(job);
        if (m.type === 'error') p.reject(new Error(m.message));
        else if (m.type === 'position') p.resolve(m.result);
        else if (m.type === 'grid') p.resolve(m.cells);
        else if (m.type === 'batch') p.resolve(m.results);
      };
      this.worker.onerror = (e) => reject(new Error(e.message));
      this.send({ type: 'init', pack });
    });
  }

  private send(m: WorkerRequest) { this.worker?.postMessage(m); }

  private request<T>(build: (job: number) => WorkerRequest, onProgress?: (d: number, t: number) => void): Promise<T> {
    return this.ready.then(() => new Promise<T>((resolve, reject) => {
      const job = ++this.job;
      // jobs anteriores do mesmo tipo ficam obsoletos; rejeita-os para liberar a UI
      for (const [id, p] of this.pending) { if (id < job) { p.reject(new Error('cancelado')); this.pending.delete(id); } }
      this.pending.set(job, { resolve: resolve as (v: unknown) => void, reject, ...(onProgress ? { onProgress } : {}) });
      this.send(build(job));
    }));
  }

  position(args: Omit<Extract<WorkerRequest, { type: 'position' }>, 'type' | 'job'>): Promise<PositionMetrics> {
    return this.request((job) => ({ type: 'position', job, ...args }));
  }

  grid(metric: 'visibility' | 'shade', whenLocal: string | null, onProgress?: (d: number, t: number) => void): Promise<GridCell[]> {
    return this.request((job) => ({ type: 'grid', job, metric, whenLocal }), onProgress);
  }

  batch(positionIds: readonly string[], whenLocal: string | null): Promise<PositionMetrics[]> {
    return this.request((job) => ({ type: 'batch', job, positionIds, whenLocal }));
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    for (const p of this.pending.values()) p.reject(new Error('encerrado'));
    this.pending.clear();
  }
}
