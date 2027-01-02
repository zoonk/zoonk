/** Called as a query starts. What it returns is called when that query ends, with its error if it failed. */
export type QueryTimer = (sql: string) => (error?: unknown) => void;

declare global {
  /** On `globalThis`: Next bundles a server's code several times, and they share one database pool. */
  var zoonkQueryTimer: QueryTimer | undefined;
}

export function startQueryTimer(sql: string | undefined): ReturnType<QueryTimer> | undefined {
  return sql ? globalThis.zoonkQueryTimer?.(sql) : undefined;
}

export function registerQueryTimer(timer: QueryTimer): void {
  globalThis.zoonkQueryTimer = timer;
}
