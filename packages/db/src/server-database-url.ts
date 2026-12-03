/** Next servers read the URL their config resolved, so a deployment never runs the checkout lookup. */
export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL;
}
