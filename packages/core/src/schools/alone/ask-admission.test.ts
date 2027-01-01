import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { mockAdminSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { resetMail } from "../_test-utils/reset-mail";
import { asAccount, signOutOfSchool } from "../_test-utils/sign-in";
import { CALCULUS, type TeacherAlone, makeTeacherAlone } from "../_test-utils/teacher-alone";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { joinSchool } from "../invitations/join-school";
import { makeClassCards, seeClassKeys } from "../keys/class-keys";
import { seeFirstDay } from "../schools/first-day";
import { getMySchools } from "../schools/my-schools";
import { settleAdmission } from "../staff/settle-admission";
import {
  type Staff,
  agree,
  askColleague,
  codeTo,
  enterWithCard,
  fillIn,
  mailsTo,
  readAdmission,
  settle,
  teamMails,
  wrongFor,
} from "./_test-utils/ask-flow";
import { ADMISSION_VERSIONS } from "./admission-version";
import { nameColleague, sayWhereYouTeach } from "./ask-admission";
import { askAnotherColleague } from "./ask-colleague-again";
import { sayNotMe, sayYesAsColleague, seeColleagueAsk } from "./colleague";
import { askSchoolEmailCode, proveSchoolEmail } from "./prove-school-email";
import { seeAdmission } from "./see-admission";
import { askColleagueAgain } from "./write-to-colleague";

vi.mock("@zoonk/auth", () => import("../../../../auth/src/testing"));

describe("a teacher alone who asks to let their students in", { timeout: 60_000 }, () => {
  let alone: TeacherAlone;
  let staff: Staff;

  beforeEach(async () => {
    resetMail();
    runDeferredWork();
    staff = await signInStaffWithPasskey();
    alone = await makeTeacherAlone();
  }, 60_000);

  it("goes from the first question to a student who's in, and nothing opens before the last yes", async () => {
    const { address, classId, schoolId, signIn } = alone;
    const see = async () => (await ready(askSchool(seeAdmission, { schoolId }))).state;
    const cards = () => changeSchool(makeClassCards, { classId: classId("8A") });

    await expect(see()).resolves.toBe("filling");

    await expect(askSchool(seeClassKeys, { classId: classId("8A") })).resolves.toMatchObject({
      data: { missing: "ask" },
    });

    // Asking wouldn't open it, so its page doesn't say to.
    await expect(askSchool(seeClassKeys, { classId: classId("7B") })).resolves.toMatchObject({
      data: { missing: "age" },
    });

    const link = await askColleague(alone);

    await expect(see()).resolves.toBe("colleague");
    await expect(cards()).resolves.toMatchObject({ reason: "practiceSpace" });

    // The answer the teacher's page gets never holds what would let them answer for the colleague.
    await expect(readAdmission(schoolId)).resolves.toMatchObject({ colleagueSaidYesAt: null });

    signOutOfSchool();

    await expect(seeColleagueAsk(link)).resolves.toStrictEqual({
      ask: {
        classes: ["8A"],
        colleague: "Rita Bloom",
        isForGrownUps: false,
        saidYes: false,
        school: "Riverbend School",
        teacher: { email: address("teresa"), name: "Teresa Orr" },
      },
      status: "ready",
    });

    await expect(sayYesAsColleague({ code: null, link })).resolves.toStrictEqual({ status: "yes" });
    expect(teamMails()).toStrictEqual(["Schools: Teresa Orr asks to let their students log in"]);

    await signIn();

    await expect(see()).resolves.toBe("checking");
    await expect(cards()).resolves.toMatchObject({ reason: "practiceSpace" });

    const { id } = await readAdmission(schoolId);

    await expect(settle(staff, id)).resolves.toStrictEqual({ status: "approved" });
    expect(mailsTo(alone.account.email)).toHaveLength(1);

    await signIn();

    await expect(see()).resolves.toBe("approved");

    await expect(askSchool(seeFirstDay, { schoolId })).resolves.toMatchObject({
      data: { loginClassId: classId("8A"), studentLogins: "cards" },
    });

    const { comeBack } = await enterWithCard(alone);
    comeBack();

    await expect(getMySchools()).resolves.toMatchObject({ kind: "student" });
  });

  it("takes no public address, no other domain and no second address of the same person", async () => {
    const { address, account, schoolId } = alone;

    await ready(
      changeSchool(sayWhereYouTeach, {
        place: { from: "typed", name: "Riverbend School", town: null },
        schoolId,
      }),
    );

    for (const email of [
      "teresa@gmail.com",
      "teresa@outlook.com",
      "teresa@icloud.com",
      "teresa@yahoo.com.br",
      "teresa@privaterelay.appleid.com",
      "teresa@mozmail.com",
      "teresa@mailinator.com",
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await expect(askSchoolEmailCode({ email, schoolId })).resolves.toMatchObject({
        reason: "publicAddress",
      });
    }

    const email = address("teresa.orr");

    const name = (sent: string) =>
      changeSchool(nameColleague, { email: sent, name: "Rita Bloom", schoolId });

    // Nobody is named before the teacher's own address is proved, and only its code proves it.
    await expect(name(address("rita"))).resolves.toMatchObject({ reason: "notFound" });

    await ready(askSchoolEmailCode({ email, schoolId }));

    await expect(
      proveSchoolEmail({ code: wrongFor(codeTo(email)), email, schoolId }),
    ).resolves.toMatchObject({ reason: "codeWrong" });

    // A code sent to one address says nothing of another.
    await expect(
      proveSchoolEmail({ code: codeTo(email), email: address("principal"), schoolId }),
    ).resolves.toMatchObject({ reason: "codeGone" });

    await ready(proveSchoolEmail({ code: codeTo(email), email, schoolId }));

    await expect(name("rita@other.example")).resolves.toMatchObject({ reason: "otherDomain" });

    await expect(name(`rita@sub.${alone.domain}`)).resolves.toMatchObject({
      reason: "otherDomain",
    });

    for (const own of ["Teresa.Orr", "teresaorr", "teresa.orr+colleague"]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await expect(name(address(own))).resolves.toMatchObject({ reason: "ownAddress" });
    }

    // Their account's own address, when that's at the school too.
    await db
      .update(tables.users)
      .set({ email: address("t.orr2") })
      .where(eq(tables.users.id, account.id));

    await expect(name(address("torr2"))).resolves.toMatchObject({ reason: "ownAddress" });
    await expect(name(address("rita"))).resolves.toMatchObject({ status: "ready" });
  });

  it("asks for the address again at another school, and agrees to the words for who studies there", async () => {
    const { schoolId } = alone;
    await fillIn(alone);

    await expect(agree(alone, ADMISSION_VERSIONS.grownUps)).resolves.toMatchObject({
      reason: "changed",
    });

    await ready(
      changeSchool(sayWhereYouTeach, {
        place: { from: "typed", name: "Hilltop School", town: null },
        schoolId,
      }),
    );

    await expect(readAdmission(schoolId)).resolves.toMatchObject({
      colleagueEmail: null,
      email: null,
    });

    await expect(agree(alone)).resolves.toMatchObject({ reason: "notFound" });
    expect(mailsTo(alone.address("rita"))).toHaveLength(0);
  });

  it("isn't offered for school students where nobody read a law that clearly allows it", async () => {
    const place = { from: "typed", name: "Escola Farol", town: null } as const;
    const offered = { BR: true, GB: false, PT: false, "US-ZZ": true };

    for (const [code, isOffered] of Object.entries(offered)) {
      // oxlint-disable-next-line no-await-in-loop -- Each signs in its own teacher.
      const other = await makeTeacherAlone({ classes: [], place: code });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(
        changeSchool(sayWhereYouTeach, { place, schoolId: other.schoolId }),
      ).resolves.toMatchObject(isOffered ? { status: "ready" } : { reason: "notHere" });
    }
  });

  it("sends nobody to ask where nobody may, whatever the class's age", async () => {
    const other = await makeTeacherAlone({ place: "PT" });

    for (const name of ["7B", "8A"]) {
      // oxlint-disable-next-line no-await-in-loop -- One teacher, one page after the other.
      await expect(
        askSchool(seeClassKeys, { classId: other.classId(name) }),
      ).resolves.toMatchObject({ data: { missing: "school" } });
    }
  });

  it.each(["BR", "PT"])(
    "lets a university's students in with nobody's age asked, in %s",
    async (place) => {
      const university = await makeTeacherAlone({ classes: [CALCULUS], isUniversity: true, place });

      const { schoolId } = university;

      await expect(askSchool(seeAdmission, { schoolId })).resolves.toMatchObject({
        data: { from: null, state: "filling", tooYoung: false },
      });

      const link = await askColleague(university, ADMISSION_VERSIONS.grownUps);
      signOutOfSchool();
      await sayYesAsColleague({ code: null, link });
      const { id } = await readAdmission(schoolId);

      await expect(settle(staff, id)).resolves.toStrictEqual({ status: "approved" });

      const { comeBack } = await enterWithCard(university, "Calculus 1");
      comeBack();

      await expect(getMySchools()).resolves.toMatchObject({ kind: "student" });
    },
  );

  it("is written to once however often they press, and not without end", async () => {
    const { address, schoolId } = alone;
    await fillIn(alone);

    const answers = await Promise.all([agree(alone), agree(alone)]);

    expect(answers.filter(({ status }) => status === "ready")).toHaveLength(1);
    expect(mailsTo(address("rita"))).toHaveLength(1);

    // Pressed again at once, it's the same letter.
    await expect(askColleagueAgain(schoolId)).resolves.toMatchObject({ data: { isSent: true } });
    expect(mailsTo(address("rita"))).toHaveLength(1);

    for (const name of ["ben", "cora"]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await ready(changeSchool(askAnotherColleague, { schoolId }));

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await ready(changeSchool(nameColleague, { email: address(name), name: "Someone", schoolId }));

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await ready(agree(alone));
    }

    await ready(changeSchool(askAnotherColleague, { schoolId }));
    await ready(changeSchool(nameColleague, { email: address("dan"), name: "Dan", schoolId }));

    await expect(agree(alone)).resolves.toMatchObject({ reason: "tooManyEmails" });
  });

  it("hears from the colleague alone, by the link their own email holds", async () => {
    const { address, schoolId, signIn } = alone;
    const link = await askColleague(alone);
    const [key = "", proof = ""] = link.split(".");

    expect(proof).not.toBe("");

    const other = await makeTeacherAlone();
    const otherLink = await askColleague(other);
    const [, otherProof = ""] = otherLink.split(".");

    signOutOfSchool();

    // The key without the mailbox's own part, somebody else's part, and one made up.
    for (const forged of [key, `${key}.`, `${key}.${otherProof}`, `${randomUUID()}.${proof}`]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await expect(sayYesAsColleague({ code: null, link: forged })).resolves.toStrictEqual({
        status: "notFound",
      });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(sayNotMe(forged)).resolves.toStrictEqual({ status: "notFound" });
    }

    // The teacher, signed in at the same computer, isn't who answers: the mailbox's owner is.
    await signIn();

    await expect(sayYesAsColleague({ code: null, link })).resolves.toStrictEqual({ status: "yes" });

    const { colleagueId, colleagueSaidYesAt } = await readAdmission(schoolId);

    const login = await db.query.schoolLogins.findFirst({
      where: { personId: colleagueId ?? "" },
      with: { user: true },
    });

    expect(login?.user.email).toBe(address("rita"));

    // Twice says it once.
    signOutOfSchool();

    await expect(sayYesAsColleague({ code: null, link })).resolves.toMatchObject({
      sentTo: address("rita"),
      status: "codeNeeded",
    });

    await expect(sayYesAsColleague({ code: codeTo(address("rita")), link })).resolves.toStrictEqual(
      { status: "yes" },
    );

    await expect(readAdmission(schoolId)).resolves.toMatchObject({ colleagueSaidYesAt });
    expect(teamMails()).toHaveLength(1);
  });

  it("isn't answered by joining with the same link, or by an account that's somebody else there", async () => {
    const { account, address, schoolId } = alone;
    const link = await askColleague(alone);
    signOutOfSchool();

    // The ordinary page of an invitation lets them in and says no yes.
    await expect(joinSchool({ link })).resolves.toMatchObject({ status: "ready" });

    const { colleagueSaidYesAt, id } = await readAdmission(schoolId);

    expect(colleagueSaidYesAt).toBeNull();
    await expect(settle(staff, id)).resolves.toStrictEqual({ status: "notBothHere" });

    // The teacher moves their own account to the address they named.
    const second = await makeTeacherAlone();
    const secondLink = await askColleague(second);

    await db
      .update(tables.users)
      .set({ email: second.address("rita") })
      .where(eq(tables.users.id, second.account.id));

    signOutOfSchool();

    await expect(sayYesAsColleague({ code: null, link: secondLink })).resolves.toStrictEqual({
      status: "otherPerson",
    });

    expect(account.email).not.toBe(address("rita"));
  });

  it('stops at "That\'s not me", which nobody can approve after', async () => {
    const { schoolId, signIn } = alone;
    const link = await askColleague(alone);
    const { id } = await readAdmission(schoolId);
    signOutOfSchool();

    await expect(sayNotMe(link)).resolves.toStrictEqual({ status: "stopped" });
    await expect(sayNotMe(link)).resolves.toStrictEqual({ status: "ended" });

    await expect(sayYesAsColleague({ code: null, link })).resolves.toStrictEqual({
      status: "ended",
    });

    expect(teamMails()).toStrictEqual(["Schools: somebody named by Teresa Orr says it isn't them"]);

    await expect(settle(staff, id)).resolves.toStrictEqual({ status: "notFound" });

    // Nor by hand: the database itself holds an approval to a yes.
    await expect(
      db
        .update(tables.schoolAdmissions)
        .set({ approvedAt: new Date() })
        .where(eq(tables.schoolAdmissions.id, id)),
    ).rejects.toThrow();

    await signIn();

    await expect(askSchool(seeAdmission, { schoolId })).resolves.toMatchObject({
      data: { colleague: { name: "Rita Bloom" }, state: "saidNo" },
    });

    // Only the colleague is asked for again, even from two tabs at once.
    await Promise.all([1, 2].map(() => changeSchool(askAnotherColleague, { schoolId })));

    await expect(askSchool(seeAdmission, { schoolId })).resolves.toMatchObject({
      data: { colleague: null, email: expect.any(String), place: {}, state: "filling" },
    });
  });

  it("tells the teacher when we couldn't confirm it, and keeps no place for the colleague", async () => {
    const { account, schoolId } = alone;
    const link = await askColleague(alone);
    signOutOfSchool();
    await sayYesAsColleague({ code: null, link });
    const { colleagueId, id } = await readAdmission(schoolId);

    await expect(settle(staff, id, false)).resolves.toStrictEqual({ status: "refused" });

    expect(mailsTo(account.email).at(-1)).toMatchObject({ subject: "Your students can’t log in" });

    await expect(
      db.query.schoolLogins.findFirst({ where: { personId: colleagueId ?? "" } }),
    ).resolves.toBeUndefined();

    await expect(seeColleagueAsk(link)).resolves.toStrictEqual({ status: "ended" });
  });

  it("is approved once, by one of us with their passkey, and never without the colleague's yes", async () => {
    const { schoolId, signIn } = alone;
    const link = await askColleague(alone);
    const { id } = await readAdmission(schoolId);

    await expect(settle(staff, id)).resolves.toStrictEqual({ status: "notBothHere" });

    // The teacher asking for themselves.
    await signIn();

    await expect(
      settleAdmission({ admissionId: id, isApproved: true, note: null }),
    ).resolves.toStrictEqual({ status: "forbidden" });

    signOutOfSchool();
    await sayYesAsColleague({ code: null, link });

    mockAdminSession(staff.user.id);

    await expect(
      settleAdmission({ admissionId: id, isApproved: true, note: null }),
    ).resolves.toMatchObject({ status: "approvalNeeded" });

    // Two of us at the same moment, each with a passkey of their own.
    const other = await signInStaffWithPasskey();

    const both = await Promise.all(
      [staff, other].map(({ key, user }) =>
        asAccount(user, () =>
          withApproval(key, (approval) =>
            settleAdmission({ admissionId: id, approval, isApproved: true, note: "Called" }),
          ),
        ),
      ),
    );

    expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["approved", "notFound"]);
    await expect(settle(staff, id, false)).resolves.toStrictEqual({ status: "notFound" });
    await expect(settle(staff, randomUUID())).resolves.toStrictEqual({ status: "notFound" });
  });
});
