// Minimal reactive store without external dependencies
export class Store<S> {
  private state: S;
  private listeners: Set<(s: S) => void> = new Set();
  constructor(initial: S) {
    this.state = initial;
  }
  get(): S {
    return this.state;
  }
  set(next: Partial<S> | ((prev: S) => Partial<S>)): void {
    const patch = typeof next === 'function' ? next(this.state) : next;
    this.state = { ...this.state, ...patch } as S;
    this.listeners.forEach((fn) => fn(this.state));
  }
  subscribe(fn: (s: S) => void): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }
}
