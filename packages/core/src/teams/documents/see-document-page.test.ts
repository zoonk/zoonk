import { db, eq, foundRow, tables } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { listPoints } from "../trainings/list-points";
import { seeDocumentPage } from "./see-document-page";

const RULE = "Above $2,000, a lead has to agree.";

async function worldWithPolicy() {
  const world = await makeTeamsWorld();
  const { organizationId } = world;

  const document = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({
        audience: "team",
        organizationId,
        origin: "upload",
        state: "ready",
        title: "Policy",
      })
      .returning(),
  );

  const source = await sourceFixture({
    extractedText: ["Money back until day 30.", "", `Big orders.\n${RULE}`].join("\f"),
    kind: "upload",
    mimeType: "application/pdf",
    organizationId,
    visibility: "private",
  });

  await db
    .insert(tables.brandDocumentSources)
    .values({ documentId: document.id, sourceId: source.id });

  await world.db
    .update(tables.teamsPoints)
    .set({ page: 3, sourceId: source.id })
    .where(eq(tables.teamsPoints.id, world.draft.pointId));

  return { documentId: document.id, world };
}

describe("a page of a document", () => {
  it("opens where a course's rule is, by the number printed on it", async () => {
    const { documentId, world } = await worldWithPolicy();
    const { pointId, trainingId } = world.draft;

    const { points } = await get(world, { capability: listPoints, sent: { trainingId } });

    expect(points.find(({ id }) => id === pointId)).toMatchObject({ documentId, page: 3 });

    await expect(
      get(world, { as: "writer", capability: seeDocumentPage, sent: { documentId, pointId } }),
    ).resolves.toMatchObject({
      next: null,
      page: { number: 3, text: `Big orders.\n${RULE}` },
      previous: 1,
      rule: RULE,
      title: "Policy",
    });
  });

  it("isn't there for another company", async () => {
    const [{ documentId }, other] = await Promise.all([worldWithPolicy(), makeTeamsWorld()]);

    await expect(
      ask(other, { capability: seeDocumentPage, sent: { documentId } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
