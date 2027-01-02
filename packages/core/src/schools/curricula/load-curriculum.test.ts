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
    db.query.curriculumItems.findMany({
      columns: { id: true, isTeachable: true, publisherId: true, replacedBy: true, text: true },
      orderBy: { position: "asc" },
      where: { framework: { publisherId: run } },
    }),
  );

describe("loading an official curriculum", () => {
  it("changes nothing the second time, and never what a class was planned on", async () => {
    const run = randomUUID();

    const first = release(run, [
      ["a", "S.1", "Reads a tide table"],
      ["b", "S.2", "Names the winds"],
      ["c", null, "Ties a knot"],
      ["e", "S.5", "Reads a chart and a map"],
    ]);

    await expect(loadCurriculum(first)).resolves.toMatchObject({ added: 5, changed: 0, same: 0 });
    await expect(loadCurriculum(first)).resolves.toMatchObject({ added: 0, changed: 0, same: 5 });

    const before = await readItems(run);

    const next = release(run, [
      ["a", "S.1", "Reads and draws a tide table"],
      ["e", "S.5", "Reads a chart, and a map."],
      ["d", "S.2", "Names the winds and their dangers"],
    ]);

    await expect(loadCurriculum(next)).resolves.toMatchObject({
      added: 2,
      changed: 1,
      replaced: 3,
      same: 1,
    });

    const after = await readItems(run);

    /** What became of the row the first release made, which is the one plans point at. */
    const follow = (id: string) => {
      const was = before.find(({ publisherId }) => publisherId === `${run}-${id}`);
      return after.find((item) => item.id === was?.id);
    };

    expect(follow("a")).toMatchObject({
      isTeachable: false,
      replacedBy: `${run}-a`,
      text: "Reads a tide table",
    });

    expect(after.find(({ publisherId }) => publisherId === `${run}-a`)).toMatchObject({
      isTeachable: true,
      text: "Reads and draws a tide table",
    });

    expect(follow("b")).toMatchObject({ isTeachable: false, replacedBy: `${run}-d` });
    expect(follow("c")).toMatchObject({ isTeachable: false, replacedBy: null });

    // A comma more asks for the same.
    expect(follow("e")).toMatchObject({ isTeachable: true, text: "Reads a chart, and a map." });

    await expect(loadCurriculum(next)).resolves.toMatchObject({
      added: 0,
      changed: 0,
      replaced: 0,
    });
  });
});
