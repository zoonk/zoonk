import { type HistoryKind } from "@zoonk/core/teams/settings/history-kinds";
import { type getHistory } from "../reads";

export type HistoryEntry = Awaited<ReturnType<typeof getHistory>>["entries"][number];

/** What some of the changes say, from what was kept of each. */
export type Said<Kind extends HistoryKind> = Record<Kind, (entry: HistoryEntry) => string>;

export function toText(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

export function toNames(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((name) => typeof name === "string") : [];
}
