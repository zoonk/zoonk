import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readSharedLibrary } from "../access/shared-library";
import { type Curriculum } from "./curriculum";
import { loadCurriculum } from "./load-curriculum";

function release(
  run: string,
  items: [id: string, code: string | null, text: string][],
): Curriculum {
  return {
    framework: {
      credit: null,
      id: run,
      language: "en",
      license: null,
      name: `Tides ${run}`,
      place: "ZZ",
      publisher: "Harbor board",
      source: null,
      textUse: "show",
      validFrom: null,
      validTo: null,
      version: String(items.length),
    },
    items: [
      { code: null, id: `${run}-strand`, parent: null, teachable: false, text: "Water" },
      ...items.map(([id, code, text]) => ({
        code,
        id: `${run}-${id}`,
        parent: `${run}-strand`,
        teachable: true,
        text,
      })),
    ].map((item, order) => ({
      ...item,
      grades: ["4"],
      kind: "item",
      order,
      otherCodes: [],
      replacedBy: null,
      shortTitle: null,
      subjects: ["sea"],
    })),
  };
}

const readItems = (run: string) =>
  readSharedLibrary((db) =>
    db.curriculumItem.findMany({
      orderBy: { position: "asc" },
      select: { id: true, isTeachable: true, publisherId: true, replacedBy: true, text: true },
      where: { framework: { publisherId: run } },
    }),
  );

describe("loading an official curriculum", () => {
  it("changes nothing the second time, and a new release keeps the rows plans point at", async () => {
    const run = randomUUID();

    const first = release(run, [
      ["a", "S.1", "Reads a tide table"],
      ["b", "S.2", "Names the winds"],
      ["c", null, "Ties a knot"],
    ]);

    await expect(loadCurriculum(first)).resolves.toMatchObject({ added: 4, changed: 0, same: 0 });
    await expect(loadCurriculum(first)).resolves.toMatchObject({ added: 0, changed: 0, same: 4 });

    const before = await readItems(run);

    const next = release(run, [
      ["a", "S.1", "Reads and draws a tide table"],
      ["d", "S.2", "Names the winds and their dangers"],
    ]);

    await expect(loadCurriculum(next)).resolves.toMatchObject({
      added: 1,
      changed: 1,
      replaced: 2,
      same: 1,
    });

    const after = await readItems(run);
    const find = (id: string) => after.find(({ publisherId }) => publisherId === `${run}-${id}`);

    expect(find("a")).toMatchObject({
      id: before.find(({ publisherId }) => publisherId === `${run}-a`)?.id,
      text: "Reads and draws a tide table",
    });

    expect(find("b")).toMatchObject({ isTeachable: false, replacedBy: `${run}-d` });
    expect(find("c")).toMatchObject({ isTeachable: false, replacedBy: null });

    await expect(loadCurriculum(next)).resolves.toMatchObject({
      added: 0,
      changed: 0,
      replaced: 0,
    });
  });
});
