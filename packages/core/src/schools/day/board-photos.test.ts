import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { forgetOldRecords } from "../data/forget-old-records";
import { type BoardPhotos, removeBoardPhoto, seeBoardPhotos } from "./board-photos";
import { sayHowItWent } from "./say-how-it-went";
import { openBoardPhoto, storeBoardPhoto } from "./store-board-photo";

/** Wednesday, September 9, after class. */
const NOW = new Date("2026-09-09T22:00:00Z");
const PLACE = { day: "2026-09-09", slot: 1 };
const NOBODY = { helper: false, homeroom: false, mother: false, principal: false, student: false };

let blobs: ReturnType<typeof keepBlobStoreInMemory>;
let photo: Buffer;
let world: SchoolWorld;

const store = (photoId: string, who: Persona = "mathTeacher") =>
  world.as(who, () =>
    storeBoardPhoto({
      place: { ...PLACE, classSubjectId: world.home.classSubjectId, photoId },
      upload: { bytes: photo, name: "board" },
    }),
  );

async function stored(photoId: string): Promise<BoardPhotos> {
  const answer = await store(photoId);

  if (answer.status !== "ready") {
    throw new Error(`Expected it to be stored, not ${answer.status}`);
  }

  return answer.data;
}

const say = (state: "skipped" | "taught") =>
  world.as("mathTeacher", () =>
    changeSchool(sayHowItWent, {
      ...PLACE,
      classSubjectId: world.home.classSubjectId,
      note: "",
      state,
    }),
  );

/** Who opens it now. */
async function listOpeners({ photos: [name = ""], sessionId }: BoardPhotos) {
  const opened: Partial<Record<Persona, boolean>> = {};

  for (const who of ["helper", "homeroom", "mother", "principal", "student"] as const) {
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

  it("opens for the class's students once it was taught, and its teachers, and nobody else", async () => {
    const board = await stored(randomUUID());

    await expect(listOpeners(board)).resolves.toStrictEqual({ ...NOBODY, homeroom: true });

    await say("taught");

    await expect(listOpeners(board)).resolves.toStrictEqual({
      ...NOBODY,
      homeroom: true,
      student: true,
    });

    const { classId } = world.home;

    const list = () => askSchool(seeBoardPhotos, { classId });

    await expect(world.as("principal", list)).resolves.toMatchObject({ data: { boards: [] } });

    await expect(world.as("mathTeacher", list)).resolves.toMatchObject({
      data: { boards: [board] },
    });

    await say("skipped");

    await expect(listOpeners(board)).resolves.toMatchObject({ student: false });
    await expect(store(randomUUID(), "principal")).resolves.toMatchObject({ reason: "notTheirs" });
  });

  it("is one when it's sent twice, and gone once it's taken out", async () => {
    const photoId = randomUUID();
    const { photos, sessionId } = await stored(photoId);

    await expect(stored(photoId)).resolves.toMatchObject({ photos: [`${photoId}.webp`] });
    expect(photos).toStrictEqual([`${photoId}.webp`]);

    vi.mocked(put).mockRejectedValueOnce(new Error("The store is away"));

    await expect(store(randomUUID())).rejects.toThrow("The store is away");

    await expect(
      world.as("mathTeacher", () =>
        changeSchool(removeBoardPhoto, { name: photos[0] ?? "", sessionId }),
      ),
    ).resolves.toMatchObject({ data: { photos: [] } });

    expect([...blobs.keys()]).toStrictEqual([]);
  });

  it("goes with the students' work, years after", async () => {
    await stored(randomUUID());
    await forgetOldRecords({ now: new Date("2026-12-25"), schoolId: world.home.schoolId });

    expect(blobs.size).toBe(1);

    await forgetOldRecords({ now: new Date("2041-01-15"), schoolId: world.home.schoolId });

    expect(blobs.size).toBe(0);
  });
});
