import "server-only";
import { type Filter, type TransactionClient, asc, db, jsonAt } from "@zoonk/db";
import { unavailableMockUse } from "../mocks/_utils/mock-item-uses";
import { type ListeningPart } from "./listening-parts";

export const MAX_SETS_PER_PART = 10;

export function getPartSetsFilter({
  mockOnly = false,
  examBlueprintId,
  language,
  scriptLanguage,
  task,
}: {
  mockOnly?: boolean;
  examBlueprintId: string;
  language: string;
  scriptLanguage: string;
  task: string;
}) {
  return {
    AND: [
      { RAW: (row) => jsonAt(row.content, ["task"]).eq(task) },
      { RAW: (row) => jsonAt(row.content, ["scriptLanguage"]).eq(scriptLanguage) },
    ],
    examBlueprintId,
    items: { retiredAt: { isNull: true } },
    kind: "audio",
    language,
    mockOnly,
  } satisfies Filter<"itemSets">;
}

export type ListeningPartPick = {
  part: ListeningPart;
  setId: string | null;
  needsSet: boolean;
  lastMockUse?: number;
};

type StoredSet = {
  id: string;
  items: { attempts: { answeredAt: Date }[]; mockUses: { spentAt: Date | null }[] }[];
  mediaAssetId: string | null;
};

function getLastAnswered(set: StoredSet): number | null {
  const times = set.items.flatMap((item) => item.attempts.map((attempt) => attempt.answeredAt));
  return times.length > 0 ? Math.max(...times.map((time) => time.getTime())) : null;
}

function pickSet(sets: readonly StoredSet[]): Omit<ListeningPartPick, "part"> {
  const voiced = sets.filter((set) => set.mediaAssetId !== null);
  const answered = voiced.map((set) => ({ last: getLastAnswered(set), set }));
  const unheard = answered.filter(({ last }) => last === null).map(({ set }) => set);

  const [heardLongestAgo] = answered
    .flatMap(({ last, set }) => (last === null ? [] : [{ last, set }]))
    .toSorted((first, second) => first.last - second.last);

  const canPrepare = voiced.length < sets.length || sets.length < MAX_SETS_PER_PART;

  return {
    needsSet: unheard.length === 0 && canPrepare,
    setId: unheard[0]?.id ?? heardLongestAgo?.set.id ?? null,
  };
}

function getLastMockUse(set: StoredSet): number | undefined {
  const spent = set.items.flatMap((item) =>
    item.mockUses.flatMap((use) => (use.spentAt ? [use.spentAt.getTime()] : [])),
  );

  return spent.length > 0 ? Math.max(...spent) : (getLastAnswered(set) ?? undefined);
}

/** Internal: the caller must derive `userId` from the authenticated session. */
export async function pickListeningSets({
  client = db,
  mockOnly = false,
  now,
  exclude = [],
  examBlueprintId,
  parts,
  reuse = false,
  language,
  scriptLanguage,
  userId,
}: {
  now?: Date;
  mockOnly?: boolean;
  examBlueprintId: string;
  exclude?: readonly string[];
  client?: TransactionClient;
  parts: readonly ListeningPart[];
  reuse?: boolean;
  language: string;
  scriptLanguage: string;
  userId: string;
}): Promise<ListeningPartPick[]> {
  const blocked = mockOnly ? await unavailableMockUse(client, userId, reuse, now) : null;

  const candidates = await Promise.all(
    parts.map((part) =>
      client.query.itemSets.findMany({
        columns: { id: true, mediaAssetId: true },
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: {
          ...getPartSetsFilter({
            examBlueprintId,
            language,
            mockOnly,
            scriptLanguage,
            task: part.task,
          }),
          ...(blocked && {
            NOT: {
              items: {
                OR: [
                  { mockUses: blocked },
                  ...(reuse ? [] : [{ attempts: { userId } }]),
                  { id: { in: [...exclude] } },
                  { mockOnly: false },
                  { retiredAt: { isNotNull: true } },
                ],
              },
            },
          }),
        },
        with: {
          items: {
            columns: {},
            with: {
              attempts: {
                columns: { answeredAt: true },
                limit: 1,
                orderBy: { answeredAt: "desc" },
                where: { userId },
              },
              mockUses: { columns: { spentAt: true }, where: { userId } },
            },
          },
        },
      }),
    ),
  );

  const selected = new Set<string>();

  return parts.map((part, index) => {
    const sets = candidates[index] ?? [];

    if (!mockOnly) {
      return { part, ...pickSet(sets) };
    }

    const [recording] = sets
      .filter((set) => set.mediaAssetId && set.items.length === part.count && !selected.has(set.id))
      .map((set) => ({ id: set.id, lastMockUse: getLastMockUse(set) }))
      .toSorted((first, second) => (first.lastMockUse ?? 0) - (second.lastMockUse ?? 0));

    if (!recording) {
      return { needsSet: true, part, setId: null };
    }

    selected.add(recording.id);
    return { lastMockUse: recording.lastMockUse, needsSet: false, part, setId: recording.id };
  });
}
