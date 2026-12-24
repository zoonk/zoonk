import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { makeCourse } from "../_test-utils/teams-courses";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { seeMyCertificates } from "../proof/sent-certificates";
import { searchOwn } from "./search-own";

const DAY = new Date("2026-03-02");
const IN_SPANISH = "Reembolsos después de 30 días";

/** Nina reads Spanish, and what she was given is written in it too. The company's main language is English. */
async function givenInSpanish() {
  const world = await makeTeamsWorld();
  const { db, organizationId, people, refunds } = world;
  const { trainingId } = refunds;
  const { courseId } = await makeCourse({ language: "es", organizationId });

  await Promise.all([
    prisma.course.update({ data: { title: IN_SPANISH }, where: { id: courseId } }),
    db.teamsEdition.create({ data: { courseId, language: "es", readyAt: DAY, trainingId } }),
    db.teamsPerson.updateMany({ data: { language: "es" }, where: { id: people.nina.id } }),
  ]);

  return world;
}

describe("what somebody finds of their own", () => {
  it("finds a course by the name somebody sees, in what they read", async () => {
    const world = await givenInSpanish();

    const find = (search: string) =>
      get(world, { as: "nina", capability: searchOwn, sent: { search } });

    await expect(find("reembolsos")).resolves.toMatchObject({ courses: [{ title: IN_SPANISH }] });
    await expect(find("refunds")).resolves.toMatchObject({ courses: [] });
  });

  it("finds a certificate by the name of what they took, and lists it so", async () => {
    const world = await givenInSpanish();
    const { db, people, refunds } = world;

    const proof = {
      doneOn: DAY,
      personId: people.nina.id,
      personName: "Nina Park",
      title: "Refunds after 30 days",
      trainingId: refunds.trainingId,
    };

    await Promise.all([
      db.teamsProof.create({ data: { ...proof, code: randomUUID(), source: "here" } }),
      // From another school, it's called what its own paper says.
      db.teamsProof.create({
        data: { ...proof, code: randomUUID(), source: "elsewhere", title: "Refund rules" },
      }),
    ]);

    const { certificates } = await get(world, { as: "nina", capability: seeMyCertificates });

    expect(certificates.map(({ title }) => title).toSorted()).toStrictEqual([
      IN_SPANISH,
      "Refund rules",
    ]);

    await expect(
      get(world, { as: "nina", capability: searchOwn, sent: { search: "reembolsos" } }),
    ).resolves.toMatchObject({ certificates: [{ title: IN_SPANISH }] });
  });
});
