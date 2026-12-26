import { type HistoryKind } from "@zoonk/core/schools/history/see-history";

export function getHistoryPath({
  after,
  kind,
  name,
}: {
  /** The last row of the page before. */
  after?: string;
  kind: HistoryKind | null;
  name: string;
}) {
  const query = new URLSearchParams([
    ...(kind ? [["kind", kind]] : []),
    ...(name ? [["find", name]] : []),
    ...(after ? [["after", after]] : []),
  ]);

  return `/settings/history?${query.toString()}` as const;
}
