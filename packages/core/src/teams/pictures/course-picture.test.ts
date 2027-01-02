import { randomUUID } from "node:crypto";
import { generateLessonCovers } from "@zoonk/ai/tasks/lessons/lesson-covers";
import { foundRow } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { iconNamed } from "../../library/icons/_test-utils/icon-named";
import { draftChapterCovers, saveChapterCovers } from "../../library/lessons/lesson-cover-writing";
import { findCourseChaptersOwingCovers } from "../../library/lessons/owed-covers";
import { askLoosely } from "../_test-utils/ask-loosely";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeTraining } from "../trainings/change-training";
import { seeTraining } from "../trainings/see-training";

vi.mock("@zoonk/ai/tasks/lessons/lesson-covers", () => ({ generateLessonCovers: vi.fn() }));

const pictureNamed = (name: string) => ({ url: expect.stringContaining(`/${name}-256.webp`) });

async function draftCovers({ draft }: TeamsWorld) {
  const [chapterId = ""] = await findCourseChaptersOwingCovers(draft.courseId);

  return foundRow(
    await draftChapterCovers({ chapterId, guestId: null, workflowRunId: randomUUID() }),
  );
}

function see(world: TeamsWorld) {
  const { trainingId } = world.draft;
  return askLoosely(world, { as: "writer", capability: seeTraining, sent: { trainingId } });
}

describe("the pictures of a course a company made", () => {
  beforeEach(async () => {
    await Promise.all(["crate", "camera", "envelope"].map((name) => iconNamed(name)));

    vi.mocked(generateLessonCovers).mockImplementation(async ({ lessons }) => ({
      ...taskResult(
        lessons.map((_, index) => ({
          line: "A box waits by the van.",
          picture: index === 0 ? "camera" : null,
          setTitle: null,
        })),
      ),
      coursePicture: "crate",
    }));
  });

  it("come with its lessons' names, one of its own and one for each lesson", async () => {
    const world = await makeTeamsWorld();
    await startPaying(world);

    await saveChapterCovers(await draftCovers(world));

    expect(vi.mocked(generateLessonCovers).mock.lastCall?.[0]).toMatchObject({ forTeam: true });

    await expect(see(world)).resolves.toMatchObject({
      data: {
        editions: [{ lessons: [{ picture: pictureNamed("camera") }, {}] }, {}],
        picture: pictureNamed("crate"),
      },
    });
  });

  it("never take the place of one somebody picked while they were being chosen", async () => {
    const world = await makeTeamsWorld();
    await startPaying(world);
    const { trainingId } = world.draft;
    const covers = await draftCovers(world);

    await askLoosely(world, {
      as: "writer",
      capability: changeTraining,
      sent: { picture: "envelope", trainingId },
    });

    await saveChapterCovers(covers);

    await expect(see(world)).resolves.toMatchObject({
      data: { picture: pictureNamed("envelope") },
    });
  });
});
