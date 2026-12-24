import { io } from "next/cache.js";

/**
 * Prisma gives every query a random id, and Next fails a prerender that makes one. This stops the
 * prerender there, as an uncached read does anyway, so nothing is sent to the database either. In a
 * request, a cache, a script or a test it resolves at once.
 */
export async function outsidePrerender(): Promise<void> {
  await io();
}
