import { readHandwriting } from "@zoonk/ai/tasks/schools/read-handwriting";
import { prisma } from "@zoonk/db";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { giveWork } from "../work/give-work";
import { keepDraft } from "../work/hand-in";
import { storeOwnWorkFile } from "../work/store-work-file";
import { readPhoto } from "./read-photo";

vi.mock("@zoonk/ai/tasks/schools/read-handwriting", { spy: true });

let photo: Buffer;
let world: SchoolWorld;

async function setUp({ grades, place = "US-TX" }: { grades: object; place?: string }) {
  const where = { id: world.home.schoolId };
  const { settings: before } = await prisma.school.findUniqueOrThrow({ where });
  const settings = { ...(before as object), ai: grades, aiTools: { handwriting: true } };
  await prisma.school.update({ data: { place, settings }, where });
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

    expect(said.filter(Boolean)).toStrictEqual(["They grew."]);

    // What's written meanwhile doesn't make it new.
    await world.as("student", () =>
      changeSchool(keepDraft, { assignmentId, pasted: true, text: "They grew." }),
    );

    await expect(read(page)).resolves.toBeNull();
    expect(readHandwriting).toHaveBeenCalledOnce();

    await expect(read(await addPage(assignmentId))).resolves.toBe("They grew.");
  });

  it("goes to no model in a grade the school left off, or past what the place allows", async () => {
    await setUp({ grades: {} });
    const page = await addPage(await give());

    await expect(read(page)).resolves.toBeNull();

    // Only with the teacher there, who has nothing open.
    await setUp({ grades: { "6": "on" }, place: "BR" });

    await expect(read(page)).resolves.toBeNull();
    expect(readHandwriting).not.toHaveBeenCalled();
  });
});
