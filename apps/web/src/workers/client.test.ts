import { describe, expect, it } from 'vitest';
import { AnalysisClient, CANCELLED, type WorkerLike } from './client.ts';
import type { WorkerRequest, WorkerResponse } from './protocol.ts';

// Worker falso controlado pelo teste (GAP-07). Nada é respondido sozinho, exceto o 'ready' quando pedido.
class FakeWorker implements WorkerLike {
  onmessage: ((ev: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  sent: WorkerRequest[] = [];
  terminated = false;
  constructor(private readonly autoReady = true) {}
  postMessage(m: WorkerRequest) {
    this.sent.push(m);
    if (m.type === 'init' && this.autoReady) queueMicrotask(() => this.emit({ type: 'ready', ms: 1 }));
  }
  terminate() { this.terminated = true; }
  emit(m: WorkerResponse) { this.onmessage?.({ data: m } as MessageEvent<WorkerResponse>); }
  fail(message: string) { this.onerror?.({ message } as ErrorEvent); }
  jobs(type: string) { return this.sent.filter((m) => m.type === type).map((m) => (m as { job: number }).job); }
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const fakeMetrics = (id: string) => ({ positionId: id } as never);

function setup() {
  const workers: FakeWorker[] = [];
  const client = new AnalysisClient({}, () => { const w = new FakeWorker(); workers.push(w); return w; });
  return { client, workers, w: () => workers.at(-1)! };
}

describe('AnalysisClient (GAP-07)', () => {
  it('pedido de outro tipo NÃO cancela o heatmap; o mesmo tipo cancela o anterior', async () => {
    const { client, w } = setup();
    const grid1 = client.grid('visibility', null);
    const pos = client.position({ positionId: 'p1', posture: 'seated', whenLocal: null });
    const batch = client.batch(['p1'], null);
    await tick();
    const [g1] = w().jobs('grid'), [p1] = w().jobs('position'), [b1] = w().jobs('batch');
    w().emit({ type: 'position', job: p1!, result: fakeMetrics('p1') });
    w().emit({ type: 'batch', job: b1!, results: [] });
    w().emit({ type: 'grid', job: g1!, metric: 'visibility', cells: [], ms: 1 });
    await expect(pos).resolves.toEqual({ positionId: 'p1' });
    await expect(batch).resolves.toEqual([]);
    await expect(grid1).resolves.toEqual([]);

    const gA = client.grid('visibility', null);
    const gB = client.grid('shade', null);
    await expect(gA).rejects.toThrow(CANCELLED);
    await tick();
    w().emit({ type: 'grid', job: w().jobs('grid').at(-1)!, metric: 'shade', cells: [], ms: 1 });
    await expect(gB).resolves.toEqual([]);
    expect(client.pendingCount).toBe(0);
  });

  it('dois lugares lado a lado (Comparar) não cancelam um ao outro; trocar o lugar de uma coluna cancela só a dela', async () => {
    const { client, w } = setup();
    const at = (id: string) => ({ positionId: id, posture: 'seated' as const, whenLocal: null });
    const old = client.position(at('a0'), 'a');
    const b = client.position(at('b'), 'b');
    const a = client.position(at('a1'), 'a');
    await expect(old).rejects.toThrow(CANCELLED);
    await tick();
    const jobs = w().jobs('position');
    expect(jobs).toHaveLength(2);
    for (const m of w().sent) if (m.type === 'position') w().emit({ type: 'position', job: m.job, result: fakeMetrics(m.positionId) });
    await expect(Promise.all([a, b])).resolves.toEqual([{ positionId: 'a1' }, { positionId: 'b' }]);
  });

  it('cancelamento durante a inicialização não envia o pedido obsoleto ao worker', async () => {
    const { client, w } = setup();
    const a = client.position({ positionId: 'a', posture: 'seated', whenLocal: null });
    const b = client.position({ positionId: 'b', posture: 'seated', whenLocal: null });
    await expect(a).rejects.toThrow(CANCELLED);
    await tick();
    expect(w().sent.filter((m) => m.type === 'position')).toHaveLength(1);
    w().emit({ type: 'position', job: w().jobs('position')[0]!, result: fakeMetrics('b') });
    await expect(b).resolves.toEqual({ positionId: 'b' });
  });

  it('erro do worker depois de pronto rejeita TODOS os pendentes (não ficam pendurados) e o próximo pedido recria o worker', async () => {
    const { client, workers, w } = setup();
    const g = client.grid('visibility', null);
    const p = client.position({ positionId: 'x', posture: 'seated', whenLocal: null });
    await tick();
    w().fail('boom');
    await expect(g).rejects.toThrow('boom');
    await expect(p).rejects.toThrow('boom');
    expect(workers[0]!.terminated).toBe(true);
    const again = client.position({ positionId: 'y', posture: 'seated', whenLocal: null });
    await tick();
    expect(workers).toHaveLength(2);
    w().emit({ type: 'position', job: w().jobs('position')[0]!, result: fakeMetrics('y') });
    await expect(again).resolves.toEqual({ positionId: 'y' });
  });

  it('erro sem job depois de pronto rejeita pendentes; erro com job rejeita só aquele', async () => {
    const { client, w } = setup();
    const a = client.grid('visibility', null);
    const b = client.batch(['q'], null);
    await tick();
    w().emit({ type: 'error', job: w().jobs('batch')[0]!, message: 'posição inexistente' });
    await expect(b).rejects.toThrow('posição inexistente');
    expect(client.pendingCount).toBe(1);
    w().emit({ type: 'error', job: null, message: 'estado inválido' });
    await expect(a).rejects.toThrow('estado inválido');
  });

  it('falha repetida: desiste depois de 3 recriações, com mensagem clara', async () => {
    let made = 0;
    const client = new AnalysisClient({}, () => { made++; throw new Error('sem suporte a workers'); });
    for (let i = 0; i < 3; i++) await expect(client.position({ positionId: 'z', posture: 'seated', whenLocal: null })).rejects.toThrow('sem suporte');
    await expect(client.position({ positionId: 'z', posture: 'seated', whenLocal: null })).rejects.toThrow(/repetidamente/);
    expect(made).toBeLessThanOrEqual(4);
  });

  it('dispose rejeita pendentes, encerra o worker e recusa novos pedidos', async () => {
    const { client, w } = setup();
    const g = client.grid('visibility', null);
    await tick();
    client.dispose();
    await expect(g).rejects.toThrow('encerrado');
    expect(w().terminated).toBe(true);
    await expect(client.batch([], null)).rejects.toThrow('encerrado');
  });

  it('respostas atrasadas de pedidos cancelados são ignoradas', async () => {
    const { client, w } = setup();
    const a = client.position({ positionId: 'a', posture: 'seated', whenLocal: null });
    await tick();
    const jobA = w().jobs('position')[0]!;
    const b = client.position({ positionId: 'b', posture: 'seated', whenLocal: null });
    await expect(a).rejects.toThrow(CANCELLED);
    await tick();
    w().emit({ type: 'position', job: jobA, result: fakeMetrics('a') }); // atrasada
    w().emit({ type: 'position', job: w().jobs('position')[1]!, result: fakeMetrics('b') });
    await expect(b).resolves.toEqual({ positionId: 'b' });
  });
});
