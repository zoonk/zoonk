import { put } from "@vercel/blob";
import { zipSync } from "fflate";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { keepBlobStoreInMemory } from "../../_test-utils/blob-uploads";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { checkWork } from "./check-work";
import { giveWork } from "./give-work";
import { handIn, removeWorkFile } from "./hand-in";
import { storeOwnWorkFile, storeWorkFileFor } from "./store-work-file";
import { MOST_FILES } from "./work-file-names";

const HTML = Buffer.from("<html>hi</html>");
const VOICE = Buffer.concat([Buffer.from("1a45dfa3", "hex"), Buffer.alloc(200)]);
const PDF = Buffer.from("%PDF-1.7 two plants");

type Accepts = ("file" | "photo" | "text" | "voice")[];

let blobs: ReturnType<typeof keepBlobStoreInMemory>;
let photo: Buffer;
let world: SchoolWorld;

function ready<Data>(answer: { status: string }): Data {
  if (answer.status !== "ready" || !("data" in answer)) {
    throw new Error(`Expected it to be ready: ${JSON.stringify(answer)}`);
  }

  return answer.data as Data;
}

async function give(accepts: Accepts) {
  const { classSubjectId, enrollmentId } = world.home;

  const given = await world.as("mathTeacher", () =>
    changeSchool(giveWork, {
      classSubjectId,
      dueOn: null,
      enrollmentIds: [enrollmentId],
      work: { accepts, kind: "file", prompt: "", title: "Two plants" },
    }),
  );

  return ready<{ assignmentId: string }>(given).assignmentId;
}

type Stored = { files: { kind: string; name: string }[]; workId: string };

const add = (assignmentId: string, bytes: Uint8Array, name = "page") =>
  world.as("student", () => storeOwnWorkFile({ assignmentId, upload: { bytes, name } }));

const remove = (assignmentId: string, name: string) =>
  world.as("student", () => changeSchool(removeWorkFile, { assignmentId, name }));

const listFiles = (assignmentId: string) =>
  [...blobs.keys()].filter((path) => path.includes(assignmentId));

/** Every file a row of this work names. */
async function listNamed(assignmentId: string) {
  const works = await workInSchool(world.home.schoolId, ({ db }) =>
    db.query.works.findMany({ where: { assignmentId } }),
  );

  return new Set(works?.flatMap(({ fileUrls }) => fileUrls));
}

describe("a file a student hands in", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();

    photo = await sharp({ create: { background: "#7a9", channels: 3, height: 40, width: 60 } })
      .png()
      .toBuffer();
  });

  beforeEach(() => {
    blobs = keepBlobStoreInMemory();
  });

  it("is stored only where it can be handed in, and only as many as a work takes", async () => {
    const assignmentId = await give(["voice"]);

    // One after another and all at once: the row counts them, not the page.
    const sent = await Promise.all(
      Array.from({ length: MOST_FILES + 3 }, () => add(assignmentId, VOICE)),
    );

    expect(sent.filter(({ status }) => status === "ready")).toHaveLength(MOST_FILES);

    expect(sent.filter((one) => "reason" in one && one.reason === "tooManyFiles")).toHaveLength(3);
    expect(listFiles(assignmentId)).toHaveLength(MOST_FILES);

    const { assignmentId: lessonId } = world.home.given;

    await expect(add(lessonId, VOICE)).resolves.toMatchObject({ reason: "notForYou" });
    expect(listFiles(lessonId)).toStrictEqual([]);
  });

  it("is what its bytes say, whatever its name or the browser says", async () => {
    const [voices, papers] = await Promise.all([give(["voice"]), give(["file"])]);

    // The reviewer's page, called a recording.
    await expect(add(voices, HTML, "voice.m4a")).resolves.toMatchObject({ reason: "otherKind" });
    await expect(add(voices, photo, "voice.m4a")).resolves.toMatchObject({ reason: "otherKind" });

    const docx = zipSync({ "word/document.xml": new Uint8Array([1]) });
    const program = Buffer.from("4d5a900003000000", "hex");

    await expect(add(papers, program, "plants.pdf")).resolves.toStrictEqual({
      status: "unreadable",
    });

    await expect(
      add(papers, zipSync({ "run.js": new Uint8Array([1]) }), "a.docx"),
    ).resolves.toStrictEqual({ status: "unreadable" });

    for (const [bytes, name] of [
      [PDF, "plants.txt"],
      [docx, "plants"],
      [Buffer.from("day,cm\n1,4"), "plants.csv"],
      [photo, "plants.pdf"],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- In the order they're listed.
      ready(await add(papers, bytes, name));
    }

    expect(listFiles(voices)).toStrictEqual([]);

    expect(listFiles(papers).map((path) => path.split(".").at(-1))).toStrictEqual([
      "pdf",
      "docx",
      "csv",
      "webp",
    ]);
  });

  it("is gone once it's taken out, and one that couldn't be stored leaves no name", async () => {
    const assignmentId = await give(["photo"]);
    const first = ready<Stored>(await add(assignmentId, photo));

    ready(await remove(assignmentId, first.files[0]?.name ?? ""));

    expect(listFiles(assignmentId)).toStrictEqual([]);

    vi.mocked(put).mockRejectedValueOnce(new Error("The store is away"));

    await expect(add(assignmentId, photo)).rejects.toThrow("The store is away");
    await expect(listNamed(assignmentId)).resolves.toStrictEqual(new Set());
  });

  it("stays with an earlier try that shows it, when it's taken out of the next one", async () => {
    const assignmentId = await give(["photo"]);
    const { files, workId } = ready<Stored>(await add(assignmentId, photo));

    ready(
      await world.as("student", () =>
        changeSchool(handIn, { assignmentId, over: [""], text: null }),
      ),
    );

    ready(
      await world.as("mathTeacher", () =>
        changeSchool(checkWork, { result: "again", words: "Closer?", workId }),
      ),
    );

    ready(await remove(assignmentId, files[0]?.name ?? ""));

    expect(listFiles(assignmentId)).toHaveLength(1);
  });

  it("is a photo of the page when the teacher hands it in, whatever else was asked for", async () => {
    const assignmentId = await give(["text"]);
    const { enrollmentId } = world.home;

    const store = (bytes: Uint8Array) =>
      world.as("mathTeacher", () =>
        storeWorkFileFor({ assignmentId, enrollmentId, upload: { bytes, name: "page" } }),
      );

    await expect(store(HTML)).resolves.toMatchObject({ reason: "otherKind" });
    await expect(store(photo)).resolves.toMatchObject({ data: { files: [{ kind: "photo" }] } });
    expect(listFiles(assignmentId)).toHaveLength(1);
  });
});
