import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Step, db, foundRow, matching, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { vi } from "vitest";
import { cliTokenFixture } from "../../../../auth/src/_test-utils/cli-tokens";
import {
  type passkeyFixture,
  signApproval,
} from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import { deleteRetiredSteps } from "../../library/lessons/lesson-versions";
import {
  type ContentFixDecision,
  approveContentFixes,
  getContentFixApprovalOptions,
} from "../decide-content-fix";
import { proposeContentFix } from "../propose-content-fix";
import {
  proposeContentFixRevert,
  proposeContentFixRevertInAdmin,
} from "../propose-content-fix-revert";
import { rejectContentFix } from "../reject-content-fix";

export const PROPOSE_SCOPES = [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE, "offline_access"];

export const intro = { text: "Two and two make four.", title: "Adding" };

export const question = {
  basis: { position: 0, quote: "Two and two make four." },
  options: [
    { id: "a", isCorrect: true, reason: "Two and two make four.", text: "4" },
    { id: "b", isCorrect: false, reason: "That's two and three.", text: "5" },
  ],
  question: "What is 2 + 2?",
};

export async function signInProposer(scopes = PROPOSE_SCOPES) {
  const user = await userFixture({ role: "admin" });
  const { accessToken } = await cliTokenFixture({ scopes, user });
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
  return user;
}

export async function publishedLesson() {
  const lesson = await libraryLessonFixture({ contentStatus: "completed" });

  const [reading, check] = await Promise.all([
    libraryStepFixture({ content: intro, lessonId: lesson.id, position: 0 }),
    libraryStepFixture({ content: question, kind: "check", lessonId: lesson.id, position: 1 }),
  ]);

  return { check, lesson, reading };
}

/** A language lesson linked to a skill, which every lesson with questions has. */
export async function skilledLanguageLesson(options?: Parameters<typeof languageLessonFixture>[0]) {
  const [created, skill] = await Promise.all([languageLessonFixture(options), skillFixture()]);
  await lessonSkillFixture({ lessonId: created.lesson.id, skillId: skill.id });
  return { ...created, skill };
}

/** Days after a fix: the screens it replaced are gone, for whoever undoes it then. */
export async function sweepFirstVersion(lessonId: string) {
  await db
    .update(tables.steps)
    .set({ retiredAt: new Date(0) })
    .where(matching.steps({ lessonId, version: 1 }));

  await deleteRetiredSteps();
}

export function fixedQuestion(step: Pick<Step, "id">) {
  return {
    changes: [
      {
        id: step.id,
        model: "Step",
        set: { content: { ...question, question: "What is 2 plus 2?" } },
      },
    ],
    reason: "Spell out the operation for screen readers.",
  };
}

export function rename(id: string, title: string) {
  return { id, model: "Lesson", set: { title } };
}

async function proposeBatch(input: unknown) {
  const result = await proposeContentFix(input);

  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
  }

  return result;
}

function firstFix<Fix>(fixes: readonly Fix[]): Fix {
  const [fix] = fixes;

  if (!fix) {
    throw new Error("Expected a fix");
  }

  return fix;
}

export async function proposeFix(input: unknown) {
  const batch = await proposeBatch(input);
  return firstFix(batch.fixes);
}

type Proposal = Awaited<ReturnType<typeof proposeContentFix>>;

/** A single fix's proposal, as a batch of one. */
function single(result: Proposal) {
  return result.status === "proposed" ? { ...result, fix: firstFix(result.fixes) } : result;
}

export async function revertFix(input: unknown) {
  return single(await proposeContentFixRevert(input));
}

export async function revertInAdmin(input: { fixId: string; reason: string }) {
  return single(await proposeContentFixRevertInAdmin(input));
}

/** The fix of a revert that must have been proposed. */
export function proposedFix(result: ReturnType<typeof single>) {
  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
  }

  return result.fix;
}

/** One fix's outcome out of its batch's decision. */
function decisionOf(fixId: string, result: ContentFixDecision) {
  if (result.status !== "decided") {
    return result;
  }

  const { fixes, ...decided } = result;
  return { ...decided, fix: fixes.find((fix) => fix.id === fixId) };
}

async function batchOfFix(fixId: string): Promise<string> {
  const fix = foundRow(await db.query.contentFixes.findFirst({ where: { id: fixId } }));
  return fix.batchId;
}

export async function optionsFor(fixId: string) {
  return getContentFixApprovalOptions({ batchId: await batchOfFix(fixId), fixIds: [fixId] });
}

export async function approveFix({
  assertion,
  fixId,
}: {
  assertion: PasskeyAssertion;
  fixId: string;
}) {
  return decisionOf(
    fixId,
    await approveContentFixes({ assertion, batchId: await batchOfFix(fixId) }),
  );
}

export async function rejectFix(fixId: string) {
  return decisionOf(fixId, await rejectContentFix(fixId));
}

export async function approve({
  fixId,
  key,
}: {
  fixId: string;
  key: Awaited<ReturnType<typeof passkeyFixture>>;
}) {
  const options = await optionsFor(fixId);

  if (options.status !== "ready") {
    throw new Error(`Expected approval options, got ${JSON.stringify(options)}`);
  }

  return approveFix({
    assertion: signApproval({ challenge: options.options.challenge, key }),
    fixId,
  });
}

/** Someone who may approve signs in and approves the fix, which must apply. */
export async function applyFix(fixId: string) {
  const { key } = await signInStaffWithPasskey();
  const decision = await approve({ fixId, key });

  if (!("fix" in decision) || decision.fix?.status !== "applied") {
    throw new Error(`Expected an applied fix, got ${JSON.stringify(decision)}`);
  }

  return { key };
}

/** Proposes the changes and has them applied. */
export async function applyChanges(changes: object[], reason = "Correct the stored content.") {
  await signInProposer();
  const fix = await proposeFix({ changes, reason });
  return { fix, ...(await applyFix(fix.id)) };
}
