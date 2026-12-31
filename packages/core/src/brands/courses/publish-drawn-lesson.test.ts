import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { drawLessonFixture } from "../../library/drawings/_test-utils/drawn-lesson";
import { fakeStage } from "../../library/drawings/_test-utils/fake-stage";
import { drawingOfScreens } from "../../library/drawings/drawing-of-screens";
import { withStage } from "../../library/drawings/page/open-stage";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { startPaying } from "../../teams/_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../../teams/_test-utils/teams-world";
import { undoBrandChanges } from "../changes/publish-brand-changes";
import { type DrawnEditsInput } from "./drawn-edits-contract";
import { publishDrawnLesson } from "./publish-drawn-lesson";

vi.mock("../../library/drawings/page/open-stage", () => ({
  withStage: vi.fn((_load: unknown, work: (stage: typeof fakeStage) => unknown) => work(fakeStage)),
}));

async function drawnLesson() {
  const world = await makeTeamsWorld();
  await startPaying(world);
  const { lessonId } = world.draft;
  await drawLessonFixture(foundRow(await db.query.lessons.findFirst({ where: { id: lessonId } })));

  const readNow = async () => {
    const steps = await db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId, ...CURRENT_STEPS },
    });

    const drawing = await db.query.lessonDrawings.findFirst({
      columns: { book: true, id: true, words: true },
      where: { id: drawingOfScreens(steps) ?? "" },
    });

    return {
      drawing: foundRow(drawing),
      said: JSON.stringify(steps.map(({ content }) => content)),
    };
  };

  return { lessonId, readNow, world };
}

function publish(
  world: TeamsWorld,
  edits: Omit<DrawnEditsInput, "requestKey" | "version"> &
    Partial<Pick<DrawnEditsInput, "requestKey" | "version">>,
  as: "nina" | "writer" = "writer",
) {
  const { organizationId } = world;
  const input = { requestKey: randomUUID(), version: 1, ...edits };
  return world.as(as, () => publishDrawnLesson({ input, organizationId }));
}

const SAID = { "cases.0.after": "It landed on the left side." };

describe(publishDrawnLesson, () => {
  it("makes the lesson again from the words somebody changed, once for one press, and undoes it", async () => {
    const { lessonId, readNow, world } = await drawnLesson();
    const before = await readNow();
    const press = { lessonId, requestKey: randomUUID(), said: SAID };

    const published = await publish(world, press);

    expect(published).toMatchObject({ status: "published" });
    expect((await readNow()).said).toContain("It landed on the left side.");

    vi.mocked(withStage).mockClear();

    await expect(publish(world, press)).resolves.toStrictEqual(published);
    expect(withStage).not.toHaveBeenCalled();

    // Somebody who still sees the version before it writes over nothing.
    await expect(publish(world, { lessonId, said: SAID })).resolves.toStrictEqual({
      status: "changed",
    });

    const batchId = "batchId" in published ? published.batchId : "";
    const { organizationId } = world;
    await world.as("writer", () => undoBrandChanges({ input: { batchId }, organizationId }));

    await expect(readNow()).resolves.toStrictEqual(before);
  });

  it("changes nothing for somebody who only takes lessons, or of another company's", async () => {
    const [{ lessonId, readNow, world }, other] = await Promise.all([drawnLesson(), drawnLesson()]);
    const before = await readNow();
    vi.mocked(withStage).mockClear();

    await expect(publish(world, { lessonId, said: SAID }, "nina")).resolves.toMatchObject({
      status: "forbidden",
    });

    await expect(publish(other.world, { lessonId, said: SAID })).resolves.toStrictEqual({
      status: "invalid",
    });

    expect(withStage).not.toHaveBeenCalled();
    await expect(readNow()).resolves.toStrictEqual(before);
  });
});
