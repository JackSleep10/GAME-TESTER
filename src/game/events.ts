// Lightweight browser-safe EventEmitter (no Node 'events' dependency)
export class Emitter {
  private listeners: Map<string, Set<(args: any[]) => void>> = new Map();
  on(event: string, fn: (...args: any[]) => void) {
    let set = this.listeners.get(event);
    if (!set) { set = new Set(); this.listeners.set(event, set); }
    set.add(fn);
    return () => this.off(event, fn);
  }
  off(event: string, fn: (...args: any[]) => void) {
    this.listeners.get(event)?.delete(fn);
  }
  emit(event: string, ...args: any[]) {
    this.listeners.get(event)?.forEach((fn) => fn.apply(null, args as any));
  }
}

export const gameEvents = new Emitter();

export enum Panel {
  None,
  Inventory,
  CharacterSheet,
  SkillTree,
  Pause,
}
