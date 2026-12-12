import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toHeldText } from "./material-items";
import { type MaterialStorage, keepStartMaterial } from "./unsent-material";

const notes = { id: "notes", readStatus: "readable", title: "Notes" } as const;
const other = { ...notes, id: "other" };

function openBox(overrides: Partial<MaterialStorage> = {}) {
  return keepStartMaterial({
    owner: "learner",
    revision: null,
    save: async () => "saved",
    sources: [],
    ...overrides,
  });
}

describe("material kept for an unsent goal", () => {
  beforeEach(() => {
    const values = new Map<string, string>();

    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("keeps words and an unsent paste in this learner's tab and sends only registered IDs", async () => {
    const save = vi.fn().mockResolvedValue("saved");
    const paste = toHeldText("Notes from class");
    const items = [paste, notes];

    await openBox({ save }).save(items, "Friday");

    expect(save.mock.calls).toStrictEqual([[{ revision: null, sourceIds: ["notes"] }]]);
    expect(openBox({ owner: "different" }).open()).toBeNull();

    expect(openBox({ revision: "saved", sources: [notes] }).open()).toMatchObject({
      items,
      words: "Friday",
    });

    expect(openBox({ revision: "removed" }).open()).toBeNull();
    expect(openBox({ revision: "changed", sources: [other] }).open()).toBeNull();
  });

  it("keeps a new private paste when the preceding removal finishes during reload", async () => {
    const removal = Promise.withResolvers<string>();
    const box = openBox({ revision: "added", save: () => removal.promise, sources: [notes] });
    const paste = toHeldText("New notes");
    const cleared = box.save([], "");
    const added = box.save([paste], "Next exam");

    expect(openBox({ revision: "removed" }).open()).toMatchObject({
      items: [paste],
      words: "Next exam",
    });

    removal.resolve("removed");
    await Promise.all([cleared, added]);
  });

  it("clears even if the learner finishes before the earlier save answers", async () => {
    const first = Promise.withResolvers<string>();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce("removed");
    const box = openBox({ save });
    const added = box.save([notes], "Friday");
    const removed = box.save([], "");
    first.resolve("saved");

    await Promise.all([added, removed]);

    expect(save.mock.calls).toStrictEqual([
      [{ revision: null, sourceIds: ["notes"] }],
      [{ revision: "saved", sourceIds: [] }],
    ]);

    expect(openBox({ revision: "removed" }).open()).toBeNull();
  });

  it("keeps a failed save locally until the account changes, without re-uploading", async () => {
    const box = openBox({ save: async () => null });

    await expect(box.save([notes], "Friday")).resolves.toBe(false);

    expect(openBox().open()).toMatchObject({ items: [notes], words: "Friday" });
    expect(openBox({ revision: "submitted" }).open()).toBeNull();
  });

  it("reports a blocked tab store when it is the only copy of a paste", async () => {
    vi.stubGlobal("sessionStorage", null);

    await expect(openBox().save([toHeldText("First note")], "")).resolves.toBe(false);
    await expect(openBox().save([notes], "")).resolves.toBe(true);
  });
});
