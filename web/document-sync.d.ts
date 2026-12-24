interface Revision {
  version: string | number
  updatedAt: string
}

interface SyncTarget extends Revision {
  key: string
  identity: object
  busy(): boolean
}

export function createDocumentSync<T extends SyncTarget>(options: {
  current(): T | null
  check(target: T, signal: AbortSignal): Promise<Revision>
  refresh(target: T, signal: AbortSignal, valid: () => boolean): Promise<void>
  notify(target: T, status: 'current' | 'changed' | 'missing' | 'offline', error?: Error & { status?: number }): void
  visible?(): boolean
  interval?: number
}): { schedule(): void; wake(): void; pause(): void; stop(): void }
