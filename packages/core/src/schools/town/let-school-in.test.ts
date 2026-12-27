import { db, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { asAccount } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import {
  addList,
  answer,
  findSchool,
  linksTo,
  makeOffice,
  openAlone,
  sentTo,
} from "../_test-utils/town-office";
import { withinSchool } from "../_test-utils/within-school";
import { readSchoolFacts } from "../access/school-facts";
import { joinSchool } from "../invitations/join-school";

const refused = (reason: string) => ({ reason, status: "refused" });

/** A town that added a school and invited who runs it, and a stranger who opened the same one and said yes. */
async function makeStranger() {
  const { ids } = await addList(1);
  const office = await makeOffice({ hasPlan: true });
  await office.add(ids);
  const [empty] = (await office.start()).waiting;
  const principal = await userFixture({ name: "Rosa Lira" });
  await ready(office.invite(empty?.id ?? "", { email: principal.email }));
  const stranger = await openAlone(ids[0] ?? "", { apart: true, name: "Mallory Any" });
  await office.add(ids);
  const pair = { schoolId: stranger.schoolId, townId: office.townId };
  await ready(answer(stranger.account, { isYes: true, ...pair }));
  return { empty, ids, office, pair, principal, stranger };
}

describe("a town's office lets a school in", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockReset();
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("gives a stranger's yes nothing, and keeps the way in of whoever really runs the school", async () => {
    const { empty, office, principal, stranger } = await makeStranger();

    await expect(readSchoolFacts(stranger.schoolId)).resolves.toMatchObject({
      isConfirmed: false,
      keepsRecords: false,
      parentId: null,
      plan: { signedById: stranger.schoolId },
    });

    await expect(office.start()).resolves.toMatchObject({
      asks: [{ by: { email: stranger.account.email, name: "Mallory Any" }, ownId: empty?.id }],
      waiting: [{ id: empty?.id, invited: { email: principal.email } }],
    });

    const [link = ""] = linksTo(principal.email);

    await expect(asAccount(principal, () => joinSchool({ link }))).resolves.toStrictEqual({
      schoolId: empty?.id,
      status: "ready",
    });

    // Pressed by mistake after that, it takes nobody's place.
    await expect(office.letIn(stranger.schoolId, stranger.account)).resolves.toStrictEqual(
      refused("alreadyHere"),
    );

    await expect(findSchool(stranger.schoolId)).resolves.toMatchObject({ parentId: null });
    await expect(findSchool(empty?.id ?? "")).resolves.toMatchObject({ parentId: office.townId });
  });

  it("turns a stranger down, who can't say yes again until the office asks", async () => {
    const { ids, office, pair, stranger } = await makeStranger();
    const { account, schoolId } = stranger;

    await expect(office.letIn(schoolId, account, false)).resolves.toMatchObject({
      status: "ready",
    });

    await expect(answer(account, { isYes: true, ...pair })).resolves.toStrictEqual(
      refused("answered"),
    );

    await expect(office.letIn(schoolId, account)).resolves.toStrictEqual(refused("answered"));

    await expect(office.start()).resolves.toMatchObject({
      asks: [],
      waiting: [{ isAsked: false }],
    });

    await expect(office.add(ids)).resolves.toMatchObject({ data: { asked: 1 } });
  });

  it("is only for the town that was told yes, by somebody lasting, and for whom the screen showed", async () => {
    const { office, stranger } = await makeStranger();
    const { account, schoolId } = stranger;
    const other = await makeOffice();
    const unconfirmed = await makeOffice({ confirmed: false });

    await expect(other.letIn(schoolId, account)).resolves.toStrictEqual(refused("answered"));

    await expect(unconfirmed.letIn(schoolId, account)).resolves.toStrictEqual(
      refused("notConfirmed"),
    );

    await expect(
      office.letIn(schoolId, { email: "rosa@example.com", name: "Rosa Lira" }),
    ).resolves.toStrictEqual(refused("changed"));

    await withinSchool(office.townId, (client) =>
      client.update(tables.schoolRoles).set({ endsAt: new Date("2099-01-01") }),
    );

    await expect(office.letIn(schoolId, account)).resolves.toStrictEqual(refused("notYours"));
    await expect(findSchool(schoolId)).resolves.toMatchObject({ parentId: null });
  });

  it("lets nobody in on the yes of somebody who doesn't run the school anymore", async () => {
    const { office, stranger } = await makeStranger();
    const { account, schoolId } = stranger;

    await withinSchool(schoolId, (client) =>
      client.update(tables.schoolRoles).set({ endsAt: new Date() }),
    );

    await expect(office.letIn(schoolId, account)).resolves.toStrictEqual(refused("changed"));
  });

  it("is held to it by the database too: a town can't write that a school said yes", async () => {
    const { ids } = await addList(1);
    const office = await makeOffice();
    const { account, schoolId } = await openAlone(ids[0] ?? "");

    await expect(
      withinSchool(office.townId, (client) =>
        client
          .insert(tables.schoolTownAsks)
          .values({ acceptedById: account.id, askedByName: "", schoolId, townId: office.townId }),
      ),
    ).rejects.toThrow();

    await office.add(ids);

    await withinSchool(office.townId, (client) =>
      client.update(tables.schoolTownAsks).set({ acceptedById: account.id }),
    );

    await expect(db.query.schoolTownAsks.findMany({ where: { schoolId } })).resolves.toMatchObject([
      { acceptedById: null },
    ]);
  });

  it("stops asking when the office takes the school off its list", async () => {
    const { ids } = await addList(1);
    const office = await makeOffice();
    const { account, schoolId } = await openAlone(ids[0] ?? "");
    await office.add(ids);
    const [empty] = (await office.start()).waiting;
    await ready(office.letGo(empty?.id ?? ""));

    await expect(office.start()).resolves.toMatchObject({ asks: [], waiting: [] });

    await expect(
      answer(account, { isYes: true, schoolId, townId: office.townId }),
    ).resolves.toStrictEqual(refused("answered"));

    await expect(office.add(ids)).resolves.toMatchObject({ data: { asked: 1 } });
    expect(sentTo(account.email)).toHaveLength(2);
  });
});
