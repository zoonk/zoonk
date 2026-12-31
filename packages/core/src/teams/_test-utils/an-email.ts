import { randomUUID } from "node:crypto";

/** For whoever a test needs there and nothing asks about. */
export function anEmail(): string {
  return `${randomUUID()}@finch.example`;
}
