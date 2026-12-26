import { tables } from "@zoonk/db";
import { beforeAll, describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { sheetOf } from "../_test-utils/files-of";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { readInspectorFile } from "../proof/inspector";
import { readCertificate } from "../proof/read-certificate";
import { renew } from "../today/company-day";
import { addLaw } from "./add-law";
import { listRequired } from "./list-required";
import { readRequired } from "./read-required";
import { readSheets } from "./read-sheets";
import { recordTaught } from "./record-taught";
import { saveLawPart } from "./save-law-part";

const DAY = "2026-04-07";

/** Brazil wants the hours and what lets the teacher teach on each certificate, and its law here has no course of ours. */
describe("a class in Recife", () => {
  let world: TeamsWorld;
  let trainingId: string;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await world.db.update(tables.teamsCompanies).set({ country: "BR", region: "PE" });

    ({ id: trainingId } = await get(world, {
      capability: addLaw,
      sent: { cardId: "br-health-services" },
    }));

    await get(world, {
      capability: saveLawPart,
      sent: { technicalLead: { name: "Renata Prado", qualification: "Engineer" }, trainingId },
    });
  });

  const teach = (
    personas: readonly Persona[],
    more: { minutes?: number; qualification?: string; sheet?: string } = {},
  ) =>
    get(world, {
      capability: recordTaught,
      sent: {
        at: "Auditório",
        by: "Camila Araújo",
        day: DAY,
        personIds: personas.map((persona) => world.people[persona].id),
        trainingId,
        ...more,
      },
    });

  const read = () => get(world, { capability: readRequired, sent: { trainingId } });

  it("isn't printed without what its law wants on it, and is once somebody says it", async () => {
    await expect(read()).resolves.toMatchObject({
      classFields: ["hours", "instructorQualifications"],
    });

    await teach(["carla"]);

    await expect(read()).resolves.toMatchObject({ all: 1, done: 0, isGiven: false, recorded: 0 });

    const sheets = () => get(world, { capability: readSheets, sent: { trainingId } });

    await expect(sheets()).resolves.toMatchObject({
      sheets: [{ missing: ["hours", "instructorQualifications"] }],
    });

    await teach(["carla"], { minutes: 480, qualification: "COREN-PE 123456" });

    await expect(sheets()).resolves.toMatchObject({
      sheets: [{ minutes: 480, missing: [], qualification: "COREN-PE 123456" }],
    });

    await teach(["carla"], {
      minutes: 480,
      qualification: "COREN-PE 123456",
      sheet: sheetOf(world.organizationId),
    });

    const proof = await world.db.query.teamsProofs.findFirst({ where: { trainingId } });

    await expect(readCertificate(proof?.code ?? "")).resolves.toMatchObject({
      minutes: 480,
      missing: [],
      taught: { by: "Camila Araújo", qualification: "COREN-PE 123456" },
    });
  });

  it("says how many have a record until somebody is asked, and then who has it of everybody asked", async () => {
    const row = async () => {
      const { trainings } = await get(world, { capability: listRequired });
      return trainings.find(({ id }) => id === trainingId);
    };

    await expect(row()).resolves.toMatchObject({ isGiven: false, recorded: 1 });

    await world.db
      .insert(tables.teamsAssignments)
      .values({ forEveryone: true, kind: "training", trainingId });

    const { elena, leo } = world.people;
    const { organizationId } = world;
    await renew({ now: new Date(), organizationId, personIds: [elena.id, leo.id] });

    await expect(row()).resolves.toMatchObject({ all: 3, done: 1, isGiven: true });
  });

  it("is on the paper of one team with its own people alone, and on everybody's with their teams", async () => {
    const readFile = (shown = {}) => get(world, { capability: readInspectorFile, sent: { shown } });
    const groupId = world.groupId("Warehouse");

    await teach(["nina"], {
      minutes: 480,
      qualification: "COREN-PE 123456",
      sheet: sheetOf(world.organizationId),
    });

    const [all, one] = await Promise.all([readFile(), readFile({ groupId })]);

    const listOf = ({ trainings }: typeof all) =>
      trainings
        .find(({ id }) => id === trainingId)
        ?.records.map(({ name, teams }) => [name, ...teams]);

    expect(all.team).toBeNull();

    expect(listOf(all)).toStrictEqual([
      ["Carla Mendes", "Warehouse"],
      ["Nina Park", "Support"],
    ]);

    expect(one.team).toBe("Warehouse");
    expect(listOf(one)).toStrictEqual([["Carla Mendes"]]);

    expect(one.trainings.flatMap(({ missing }) => missing.map(({ name }) => name))).not.toContain(
      "Leo Martins",
    );
  });
});
