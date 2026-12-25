import { readHandwriting } from "@zoonk/ai/tasks/schools/read-handwriting";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { giveWork } from "../work/give-work";
import { keepDraft, removeWorkFile } from "../work/hand-in";
import { storeOwnWorkFile } from "../work/store-work-file";
import { readPhoto } from "./read-photo";

vi.mock("@zoonk/ai/tasks/schools/read-handwriting", { spy: true });

let photo: Buffer;
let world: SchoolWorld;

async function setUp({ grades, place = "US-TX" }: { grades: object; place?: string }) {
  const where = { id: world.home.schoolId } satisfies Filter<"schools">;
  const { settings: before } = foundRow(await db.query.schools.findFirst({ where }));
  const settings = { ...(before as object), ai: grades, aiTools: { handwriting: true } };
  await db.update(tables.schools).set({ place, settings }).where(matching.schools(where));
}

async function give() {
  const { classSubjectId, enrollmentId } = world.home;

  const given = await world.as("mathTeacher", () =>
    changeSchool(giveWork, {
      classSubjectId,
      dueOn: null,
      enrollmentIds: [enrollmentId],
      work: { kind: "writing", prompt: "What did they show?", rubric: [], title: "Two plants" },
    }),
  );

  if (given.status !== "ready") {
    throw new Error(`Expected the work to be given: ${JSON.stringify(given)}`);
  }

  return given.data.assignmentId;
}

/** The page of theirs just added. */
async function addPage(assignmentId: string) {
  const stored = await world.as("student", () =>
    storeOwnWorkFile({ assignmentId, upload: { bytes: photo, name: "page" } }),
  );

  if (stored.status !== "ready") {
    throw new Error(`Expected the page to be kept, not ${stored.status}`);
  }

  const { files, workId } = stored.data;
  return { name: files.at(-1)?.name ?? "", workId };
}

const read = (page: { name: string; workId: string }) => world.as("student", () => readPhoto(page));

describe("a photo of a student's page", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();

    photo = await sharp({ create: { background: "#fff", channels: 3, height: 40, width: 60 } })
      .png()
      .toBuffer();
  });

  beforeEach(() => {
    keepBlobStoreInMemory();

    vi.mocked(readHandwriting)
      .mockReset()
      .mockResolvedValue({ data: { text: "They grew." } } as Awaited<
        ReturnType<typeof readHandwriting>
      >);
  });

  it("is read once, however often it's asked for, and a new one is read too", async () => {
    await setUp({ grades: { "6": "on" } });
    const assignmentId = await give();
    const page = await addPage(assignmentId);

    const said = await Promise.all([read(page), read(page), read(page)]);

    expect(said.filter(({ status }) => status === "read")).toStrictEqual([
      { status: "read", text: "They grew." },
    ]);

    // What's written meanwhile doesn't make it new.
    await world.as("student", () =>
      changeSchool(keepDraft, { assignmentId, over: [""], pasted: true, text: "They grew." }),
    );

    await expect(read(page)).resolves.toStrictEqual({ status: "none" });
    expect(readHandwriting).toHaveBeenCalledOnce();

    await expect(read(await addPage(assignmentId))).resolves.toStrictEqual({
      status: "read",
      text: "They grew.",
    });
  });

  it("is one of twelve a day, and then it's kept and nobody reads it", async () => {
    await setUp({ grades: { "6": "on" } });

    await db
      .delete(tables.verifications)
      .where(eq(tables.verifications.identifier, `school-photo:${world.home.personId}`));

    const assignmentId = await give();

    const readOne = async () => {
      const page = await addPage(assignmentId);
      const { status } = await read(page);

      const taken = await world.as("student", () =>
        changeSchool(removeWorkFile, { assignmentId, name: page.name }),
      );

      return [status, taken.status];
    };

    const said: string[][] = [];

    for (let count = 0; count < 14; count += 1) {
      // oxlint-disable-next-line no-await-in-loop -- Take one, have it read, take it out, again.
      said.push(await readOne());
    }

    expect(said.map(([status]) => status)).toStrictEqual([
      ...Array.from({ length: 12 }, () => "read"),
      "enoughForToday",
      "enoughForToday",
    ]);

    expect(readHandwriting).toHaveBeenCalledTimes(12);

    // The photo itself can still be handed in.
    await expect(addPage(assignmentId)).resolves.toMatchObject({ name: expect.any(String) });
  });

  it("goes to no model in a grade the school left off, or past what the place allows", async () => {
    await setUp({ grades: {} });
    const page = await addPage(await give());

    await expect(read(page)).resolves.toStrictEqual({ status: "none" });

    // Only with the teacher there, who has nothing open.
    await setUp({ grades: { "6": "on" }, place: "BR" });

    await expect(read(page)).resolves.toStrictEqual({ status: "none" });
    expect(readHandwriting).not.toHaveBeenCalled();
  });
});
