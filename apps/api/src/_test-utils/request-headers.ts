import { vi } from "vitest";

/** `next/headers` for a request that sent none, until a test signs somebody in. */
export const cookies = vi.fn(async () => new Map());
export const headers = vi.fn(async () => new Headers());
