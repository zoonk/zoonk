import "server-only";

const NEW_FOR_SECONDS = 10;

let firstPageAt: number | undefined;

/** Vercel also starts servers ahead of time, so its age counts from the first page it draws. */
export function isServerNew(): boolean {
  firstPageAt ??= process.uptime();
  return process.uptime() - firstPageAt < NEW_FOR_SECONDS;
}
