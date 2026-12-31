import { del, get } from "@vercel/blob";
import { readCv } from "@zoonk/ai/tasks/people/read-cv";
import { db } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { getRun } from "workflow/api";
import { hydrateResourceIO, observabilityRevivers } from "workflow/observability";
import { getWorld } from "workflow/runtime";
import { startCvReading } from "./cv-workflow";

const WORDS = "Nursing technician at Real Hospital Português";

vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  del: vi.fn(),
  get: vi.fn(),
}));

vi.mock("../../../../../packages/core/src/people/import/open-cv", () => ({
  openCv: vi.fn(async () => WORDS),
}));

vi.mock("@zoonk/ai/tasks/people/read-cv", () => ({ readCv: vi.fn() }));

async function sentCv() {
  const user = await userFixture();

  return {
    pathname: getSourceUploadPathname({ fileName: "cv.pdf", userId: user.id }),
    userId: user.id,
  };
}

function readRoles(userId: string) {
  return db.query.profileRoles.findMany({ where: { userId } });
}

async function readEvents(runId: string): Promise<string> {
  const chunks: string[] = [];

  for await (const chunk of getRun(runId).getReadable<string>()) {
    chunks.push(chunk);
  }

  return chunks.join("");
}

/** Everything the run's steps took and gave, which stays stored with it. */
async function readKept(runId: string): Promise<string> {
  const world = await getWorld();
  const steps = await world.steps.list({ resolveData: "all", runId });

  return JSON.stringify(
    steps.data.map((step) => {
      const { input, output } = hydrateResourceIO(step, observabilityRevivers);
      return { input, output };
    }),
  );
}

async function expectLetGo({ pathname, userId }: Awaited<ReturnType<typeof sentCv>>) {
  await expect(db.query.profiles.findFirst({ where: { userId } })).resolves.toMatchObject({
    cvRunId: null,
  });

  expect(del).toHaveBeenCalledWith(expect.stringContaining(pathname), expect.anything());
}

describe("reading a CV", () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    vi.mocked(del).mockReset();

    vi.mocked(get).mockImplementation(async (pathname) => {
      const url = `https://store.private.blob.vercel-storage.com/${pathname}`;

      return {
        blob: {
          cacheControl: "",
          contentDisposition: "",
          contentType: "application/pdf",
          downloadUrl: url,
          etag: "",
          pathname,
          size: 1,
          uploadedAt: new Date(),
          url,
        },
        headers: new Headers(),
        statusCode: 200,
        stream: new Blob([new Uint8Array([1])]).stream(),
      };
    });
  });

  it("fills the page and lets go of it, keeping none of the CV's words with the run", async () => {
    const cv = await sentCv();

    vi.mocked(readCv).mockResolvedValue(
      taskResult({
        links: [],
        projects: [],
        roles: [
          {
            endedMonth: null,
            endedYear: null,
            isCurrent: true,
            kind: "work",
            line: null,
            placeName: "Real Hospital Português",
            startedMonth: null,
            startedYear: null,
            title: "Nursing technician",
          },
        ],
        skills: [],
      }),
    );

    const runId = await startCvReading(cv);
    await getRun(runId).returnValue;

    await expect(readRoles(cv.userId)).resolves.toMatchObject([{ title: "Nursing technician" }]);

    await expectLetGo(cv);

    await expect(readEvents(runId)).resolves.toContain('"cvReady"');

    const kept = await readKept(runId);

    expect(kept).toContain("filled");
    expect(kept).not.toContain("Nursing");
  });

  it("lets go of the page and the file when the reading fails", async () => {
    recordFailureReports();
    const cv = await sentCv();
    vi.mocked(readCv).mockRejectedValue(new FatalError("The model can't be reached"));

    const runId = await startCvReading(cv);

    await expect(getRun(runId).returnValue).rejects.toThrow();

    await expectLetGo(cv);

    await expect(readEvents(runId)).resolves.toContain('"workflowError"');
    await expect(readRoles(cv.userId)).resolves.toStrictEqual([]);
  });
});
