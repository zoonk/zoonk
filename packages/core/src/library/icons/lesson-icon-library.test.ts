import { randomUUID } from "node:crypto";
import { LIBRARY_PEOPLE } from "@zoonk/ai/tasks/drawn-lesson/people";
import { generateLessonIconImage } from "@zoonk/ai/tasks/icons/lesson-icon-image";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import { EVERYONE, onlyLearner } from "../private-to";
import { blankIcon, drawnIcon, drawnImage } from "./_test-utils/icon-images";
import {
  claimLessonIcons,
  drawLessonIcon,
  releaseLessonIcon,
  searchIconCandidates,
} from "./lesson-icon-library";

function randomWord() {
  return `zq${randomUUID().replaceAll(/[\d-]/gu, "").slice(0, 10)}`;
}

function needFor(name: string, searchWords: string[] = []) {
  return { name, searchWords };
}

async function claimOne(need: ReturnType<typeof needFor>, runId: string = randomUUID()) {
  const [claim] = await claimLessonIcons({ needs: [need], readers: EVERYONE, runId });

  if (!claim) {
    throw new Error(`No row for ${need.name}`);
  }

  return claim;
}

describe(searchIconCandidates, () => {
  it("finds drawn icons by any word of their name or tags, never one that failed", async () => {
    const [word, other] = [randomWord(), randomWord()];

    const [byName, byTag] = await Promise.all([
      lessonIconFixture({ name: `${word} scale`, tags: ["justice"] }),
      lessonIconFixture({ name: `courthouse ${randomWord()}`, tags: [word, "law"] }),
      lessonIconFixture({ name: `${word} drawing`, smallUrl: null, status: "failed", url: null }),
    ]);

    const found = await searchIconCandidates(needFor(`${word} ${other}`, [other]));

    expect(found.map((icon) => icon.id).toSorted()).toStrictEqual([byName.id, byTag.id].toSorted());
  });
});

describe(claimLessonIcons, () => {
  it("gives a new name to one claim when two lessons ask at once, and both get the same running row", async () => {
    const need = needFor(`${randomWord()} stamp`);

    const [first, second] = await Promise.all([claimOne(need), claimOne(need)]);

    expect([first.claimed, second.claimed].filter(Boolean)).toHaveLength(1);
    expect(second.iconId).toBe(first.iconId);

    await expect(
      db.query.lessonIcons.findMany({ columns: { status: true }, where: { name: need.name } }),
    ).resolves.toStrictEqual([{ status: "running" }]);
  });

  it.each([
    { readers: { ownerId: null, teamId: randomUUID() }, whose: "a team's" },
    { readers: onlyLearner(randomUUID()), whose: "a learner's own" },
  ])(
    "adds no name of $whose lesson's own to the library everyone shares, and still lends it one or draws it one every lesson is offered",
    async ({ readers }) => {
      const [unknown, known] = [needFor(`${randomWord()} slip`), needFor(`${randomWord()} clock`)];
      const offered = needFor("drawing compass");
      const { id } = await lessonIconFixture({ name: known.name });

      await expect(
        claimLessonIcons({ needs: [unknown, known, offered], readers, runId: randomUUID() }),
      ).resolves.toMatchObject([{ claimed: false, iconId: id, need: known }, { need: offered }]);

      await expect(
        db.$count(tables.lessonIcons, eq(tables.lessonIcons.name, unknown.name)),
      ).resolves.toBe(0);
    },
  );

  it("has both files of every person a lesson can show, a team's own lesson too, and no model draws one", async () => {
    storeBlobUploads();

    const claims = await claimLessonIcons({
      needs: LIBRARY_PEOPLE.map((name) => needFor(name)),
      readers: { ownerId: null, teamId: randomUUID() },
      runId: randomUUID(),
    });

    const people = await db.query.lessonIcons.findMany({
      columns: { name: true, smallUrl: true, status: true, url: true },
      orderBy: { name: "asc" },
      where: { id: { in: claims.map(({ iconId }) => iconId) } },
    });

    expect(people).toStrictEqual(
      LIBRARY_PEOPLE.map((name) => ({
        name,
        smallUrl: expect.stringContaining("-96.webp"),
        status: "completed",
        url: expect.stringContaining("-256.webp"),
      })),
    );

    expect(claims.filter(({ claimed }) => claimed)).toStrictEqual([]);
    expect(generateLessonIconImage).not.toHaveBeenCalled();
  });

  it("gives a retried claim back the names its first try saved before the step failed", async () => {
    const [need, runId] = [needFor(`${randomWord()} gavel`), randomUUID()];

    vi.spyOn(db.query.lessonIcons, "findMany").mockRejectedValueOnce(new Error("Connection lost"));

    await expect(claimOne(need, runId)).rejects.toThrow("Connection lost");
    await expect(claimOne(need, runId)).resolves.toMatchObject({ claimed: true });
  });
});

describe(drawLessonIcon, () => {
  beforeEach(() => {
    storeBlobUploads();
  });

  it("draws a claimed name into its two files and completes its row, and a replayed step draws nothing more", async () => {
    const need = needFor(`${randomWord()} bank`);
    const { iconId } = await claimOne(need);

    vi.mocked(generateLessonIconImage).mockResolvedValue(drawnImage(await drawnIcon()) as never);

    await expect(drawLessonIcon({ iconId, need })).resolves.toBe(true);
    await expect(drawLessonIcon({ iconId, need })).resolves.toBe(true);

    expect(generateLessonIconImage).toHaveBeenCalledOnce();

    await expect(
      db.query.lessonIcons.findFirst({ where: { name: need.name } }).then(foundRow),
    ).resolves.toMatchObject({
      id: iconId,
      model: "openai/gpt-image-2.5-flare",
      smallUrl: expect.stringContaining("-96.webp"),
      status: "completed",
      url: expect.stringContaining("-256.webp"),
    });
  });

  it("records a refused name as failed without throwing, so its lesson doesn't wait and no other pays for it again", async () => {
    const need = needFor(`${randomWord()} mascot`);
    const { iconId } = await claimOne(need);

    vi.mocked(generateLessonIconImage).mockResolvedValue(null);

    await expect(drawLessonIcon({ iconId, need })).resolves.toBe(false);

    await expect(
      db.query.lessonIcons.findFirst({ where: { id: iconId } }).then(foundRow),
    ).resolves.toMatchObject({ status: "failed" });

    await expect(claimOne(need)).resolves.toMatchObject({ claimed: false, iconId });
  });

  it("throws on a file code can't use, so its step retries, and then leaves the name for another lesson to claim", async () => {
    const need = needFor(`${randomWord()} glass`);
    const { iconId } = await claimOne(need);

    vi.mocked(generateLessonIconImage).mockResolvedValue(drawnImage(await blankIcon()) as never);

    await expect(drawLessonIcon({ iconId, need })).rejects.toThrow("no drawing");

    await releaseLessonIcon(iconId);

    await expect(claimOne(need)).resolves.toMatchObject({ claimed: true });
  });
});
