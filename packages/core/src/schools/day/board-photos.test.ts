import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  duringNextUpload,
  keepBlobStoreInMemory,
  loseNextAnswer,
} from "../../_test-utils/blob-uploads";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { forgetOldRecords } from "../data/forget-old-records";
import { endHold, holdRecords } from "../data/hold-records";
import { moveStudent } from "../people/enrollments";
import { listMyWork } from "../student/list-my-work";
import { getWorkFileName } from "../work/hand-in-task";
import { type BoardPhotos, removeBoardPhoto, seeBoardPhotos } from "./board-photos";
import { sayHowItWent } from "./say-how-it-went";
import { openBoardPhoto, storeBoardPhoto } from "./store-board-photo";

/** Wednesday, September 9, after class. */
const NOW = new Date("2026-09-09T22:00:00Z");
const PLACE = { day: "2026-09-09", slot: 1 };

const NOBODY = {
  counselor: false,
  helper: false,
  homeroom: false,
  mother: false,
  office: false,
  principal: false,
  student: false,
};

let blobs: ReturnType<typeof keepBlobStoreInMemory>;
let photo: Buffer;
let world: SchoolWorld;

const store = (photoId: string, who: Persona = "mathTeacher", place = PLACE) =>
  world.as(who, () =>
    storeBoardPhoto({
      place: { ...place, classSubjectId: world.home.classSubjectId, photoId },
      upload: { bytes: photo, name: "board" },
    }),
  );

async function stored(photoId: string, place = PLACE): Promise<BoardPhotos> {
  const answer = await store(photoId, "mathTeacher", place);

  if (answer.status !== "ready") {
    throw new Error(`Expected it to be stored, not ${answer.status}`);
  }

  return answer.data;
}

const say = (state: "skipped" | "taught", place = PLACE) =>
  world.as("mathTeacher", () =>
    changeSchool(sayHowItWent, {
      ...place,
      classSubjectId: world.home.classSubjectId,
      note: "",
      state,
    }),
  );

const list = () => askSchool(seeBoardPhotos, { classId: world.home.classId });

/** Taken out by somebody, or why not. */
const takeOut = (who: Persona, { photos: [name = ""], sessionId }: BoardPhotos) =>
  world.as(who, () => changeSchool(removeBoardPhoto, { name, sessionId }));

/** Who opens it now. */
async function listOpeners({ photos: [name = ""], sessionId }: BoardPhotos) {
  const opened: Partial<Record<Persona, boolean>> = {};

  for (const who of [
    "counselor",
    "helper",
    "homeroom",
    "mother",
    "office",
    "principal",
    "student",
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop -- One person is signed in at a time.
    const file = await world.as(who, () =>
      openBoardPhoto({ headers: new Headers(), name, sessionId }),
    );

    opened[who] = file !== null;
  }

  return opened;
}

describe("a photo of the board", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    blobs = keepBlobStoreInMemory();
    world = await makeSchoolWorld();

    photo = await sharp({ create: { background: "#264", channels: 3, height: 40, width: 60 } })
      .png()
      .toBuffer();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens for the class's students once it was taught, the subject's teachers and whoever leads the school, and nobody else", async () => {
    const board = await stored(randomUUID());
    const staff = { principal: true };

    await expect(listOpeners(board)).resolves.toStrictEqual({ ...NOBODY, ...staff });

    await say("taught");

    await expect(listOpeners(board)).resolves.toStrictEqual({ ...NOBODY, ...staff, student: true });
    await expect(world.as("counselor", list)).resolves.toMatchObject({ status: "notFound" });

    for (const who of ["mathTeacher", "principal"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- One person is signed in at a time.
      await expect(world.as(who, list)).resolves.toMatchObject({ data: { boards: [board] } });
    }

    await say("skipped");

    await expect(listOpeners(board)).resolves.toMatchObject({ student: false });
    await expect(store(randomUUID(), "principal")).resolves.toMatchObject({ reason: "notTheirs" });
  });

  it("is taken out by whoever leads the school, and by its teacher once the year closed", async () => {
    const board = await stored(randomUUID());

    await expect(takeOut("counselor", board)).resolves.toMatchObject({ status: "notFound" });
    await expect(takeOut("principal", board)).resolves.toMatchObject({ data: { photos: [] } });

    const later = await stored(randomUUID());

    await workInSchool(world.home.schoolId, ({ db }) =>
      db
        .update(tables.schoolYears)
        .set({ state: "closed" })
        .where(eq(tables.schoolYears.id, world.home.yearId))
        .returning()
        .then(foundRow),
    );

    await expect(store(randomUUID())).resolves.toMatchObject({ reason: "yearClosed" });
    await expect(takeOut("mathTeacher", later)).resolves.toMatchObject({ data: { photos: [] } });
    expect(blobs.size).toBe(0);
  });

  it("is still a student's own from the days before they changed class, and none from after", async () => {
    const before = await stored(randomUUID());
    await say("taught");

    const moved = await world.as("principal", () =>
      changeSchool(moveStudent, {
        classId: world.homeElsewhere.classId,
        from: "2026-09-10",
        gradeKey: "7",
        personId: world.home.personId,
      }),
    );

    expect(moved.status).toBe("ready");

    vi.setSystemTime(new Date("2026-09-10T22:00:00Z"));
    const PLACE_AFTER = { day: "2026-09-10", slot: 1 };
    const after = await stored(randomUUID(), PLACE_AFTER);
    await say("taught", PLACE_AFTER);

    await expect(listOpeners(before)).resolves.toMatchObject({ student: true });
    await expect(listOpeners(after)).resolves.toMatchObject({ principal: true, student: false });

    // Their page has the old class's board under the same subject of the new one.
    const mine = await world.as("student", () => askSchool(listMyWork, {}));
    const taught = mine.status === "ready" ? mine.data.subjects.flatMap((one) => one.taught) : [];

    expect(taught.flatMap(({ photos }) => photos)).toStrictEqual(before.photos);
  });

  it("is one when it's sent twice, and gone once it's taken out", async () => {
    const photoId = randomUUID();
    const { photos, sessionId } = await stored(photoId);

    await expect(stored(photoId)).resolves.toMatchObject({ photos: [`${photoId}.webp`] });
    expect(photos).toStrictEqual([`${photoId}.webp`]);

    loseNextAnswer();

    await expect(store(randomUUID())).rejects.toThrow("The answer got lost");

    await expect(
      world.as("mathTeacher", () =>
        changeSchool(removeBoardPhoto, { name: photos[0] ?? "", sessionId }),
      ),
    ).resolves.toMatchObject({ data: { photos: [] } });

    expect([...blobs.keys()]).toStrictEqual([]);

    // The next one is taken out while it's still on its way.
    duringNextUpload((pathname) =>
      world.as("mathTeacher", () =>
        changeSchool(removeBoardPhoto, { name: getWorkFileName(pathname), sessionId }),
      ),
    );

    await stored(randomUUID());

    expect(blobs.size).toBe(0);
  });

  it.each(["everyone", "one student in the class"])(
    "stays while the records of %s are held",
    async (whose) => {
      const board = await stored(randomUUID());
      const { personId, schoolId } = world.home;

      const hold = await world.as("principal", () =>
        changeSchool(holdRecords, {
          askedBy: "A court",
          personId: whose === "everyone" ? null : personId,
          schoolId,
          until: "2026-12-01",
          why: "A case",
        }),
      );

      if (hold.status !== "ready") {
        throw new Error(`Expected a hold, not ${hold.status}`);
      }

      await expect(takeOut("mathTeacher", board)).resolves.toMatchObject({ reason: "held" });
      await expect(takeOut("principal", board)).resolves.toMatchObject({ reason: "held" });
      expect(blobs.size).toBe(1);

      await world.as("principal", () => changeSchool(endHold, { holdId: hold.data.id, schoolId }));

      await expect(takeOut("mathTeacher", board)).resolves.toMatchObject({ data: { photos: [] } });
      expect(blobs.size).toBe(0);
    },
  );

  it("goes with the students' work, years after", async () => {
    await stored(randomUUID());
    await forgetOldRecords({ now: new Date("2026-12-25"), schoolId: world.home.schoolId });

    expect(blobs.size).toBe(1);

    await forgetOldRecords({ now: new Date("2041-01-15"), schoolId: world.home.schoolId });

    expect(blobs.size).toBe(0);
  });
});
