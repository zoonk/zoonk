import { describe, expect, it } from "vitest";
import { TEAMS_CAPABILITIES } from "../_test-utils/capabilities";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { changeOwn } from "../access/run-own-capability";
import { askTeams, changeTeams } from "../access/run-teams-capability";
import { getMyCompanies } from "../company/my-companies";
import { changeRole } from "../people/change-role";
import { readHistory } from "./history";
import { HISTORY_KINDS } from "./history-kinds";
import { changeNoticeLine, readNotice, sendNotice } from "./notice";
import { getNoticeVersion } from "./notice-version";
import { markNoticeRead } from "./own-notice";
import { listRoles } from "./roles";

/** Kept, and left out of the page: a step on the way to a change that has its own line. */
const SILENT_KINDS: readonly string[] = [
  "askSituationTest",
  "claimSituation",
  "keepPastList",
  "markLessonRead",
  "openProposalPart",
  "sayWhoIsOnList",
  "sendToChat",
  "startPastTraining",
  "startPeopleList",
  "startStrangers",
  "writeListEmails",
];

describe("a company's settings", () => {
  it("has everybody read again when what they were told changes", async () => {
    const world = await makeTeamsWorld();
    const company = world.address;

    const read = () =>
      world.as("nina", () =>
        changeOwn(markNoticeRead, {
          company,
          input: {
            language: "en",
            version: getNoticeVersion(null),
            words: "We see what you finish.",
          },
        }),
      );

    const hasRead = async () => {
      const mine = await world.as("nina", () => getMyCompanies());
      return mine?.companies[0]?.hasReadNotice;
    };

    await expect(hasRead()).resolves.toBe(false);

    await read();

    await expect(hasRead()).resolves.toBe(true);

    await world.as("maya", async () => {
      await expect(askTeams(readNotice, { company, input: {} })).resolves.toMatchObject({
        data: { people: 10, read: 2, unread: 8 },
      });

      await changeTeams(changeNoticeLine, { company, input: { line: "Ask us anything." } });

      await expect(changeTeams(sendNotice, { company, input: {} })).resolves.toMatchObject({
        data: { people: 9 },
        status: "ready",
      });
    });

    await expect(hasRead()).resolves.toBe(false);

    await expect(read()).resolves.toStrictEqual({ reason: "changed", status: "refused" });

    const texts = await world.db.query.teamsTexts.findMany({ where: { kind: "notice" } });

    expect(texts).toMatchObject([{ language: "en", words: "We see what you finish." }]);
  });

  it("says who has each role somebody is given, a lead by their mark on a team", async () => {
    const world = await makeTeamsWorld();

    const { elena, leo, maya, victor, writer } = world.people;
    const look = { drawnFace: null, photo: null };

    const roles = await world.as("maya", () =>
      askTeams(listRoles, { company: world.address, input: {} }),
    );

    expect(roles).toStrictEqual({
      data: {
        emailDomain: null,
        roles: [
          { count: 1, people: [{ id: victor.id, look, name: "Victor Hale" }], role: "owns" },
          { count: 1, people: [{ id: maya.id, look, name: "Maya Torres" }], role: "runs" },
          { count: 1, people: [{ id: writer.id, look, name: "Aisha Bello" }], role: "writes" },
          {
            count: 2,
            people: [
              { id: elena.id, look, name: "Elena Petrova" },
              { id: leo.id, look, name: "Leo Martins" },
            ],
            role: "leads",
          },
        ],
      },
      status: "ready",
    });
  });

  it("says who changed what in its history, and has words for every change there is", async () => {
    const world = await makeTeamsWorld();
    const company = world.address;

    await world.as("maya", async () => {
      await changeTeams(changeRole, {
        company,
        input: { personId: world.people.noah.id, role: "writes" },
      });

      await expect(askTeams(readHistory, { company, input: {} })).resolves.toMatchObject({
        data: {
          entries: [
            {
              about: "Noah Fischer",
              after: { role: "writes" },
              before: { role: "learns" },
              by: "person",
              kind: "changeRole",
              personName: "Maya Torres",
            },
          ],
          next: null,
        },
      });
    });

    const known = new Set<string>([...HISTORY_KINDS, ...SILENT_KINDS]);
    const changes = TEAMS_CAPABILITIES.filter(({ kind }) => kind === "change");

    expect(changes.filter(({ name }) => !known.has(name)).map(({ name }) => name)).toStrictEqual(
      [],
    );
  });
});
