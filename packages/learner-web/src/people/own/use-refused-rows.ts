import { useState } from "react";

/** The things in a list whose words were refused, each until its switch moves again. */
export function useRefusedRows() {
  const [ids, setIds] = useState<readonly string[]>([]);

  return {
    /** For a switch that marks its own row: how its save tells the row. */
    forRow: (id: string) => ({
      onRefused: () => setIds((current) => [...current, id]),
      onStart: () => setIds((current) => current.filter((other) => other !== id)),
      rows: [id],
    }),
    ids,
    mark: setIds,
  };
}

export type RefusedRows = ReturnType<typeof useRefusedRows>;
export type MarkedRow = ReturnType<RefusedRows["forRow"]>;
