import "server-only";
import { applyClassChange } from "@zoonk/ai/tasks/schools/apply-class-change";
import { changeSchoolClass } from "@zoonk/ai/tasks/schools/change-school-class";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { z } from "zod";
import { returnTry, takeTry } from "../access/daily-tries";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { askAboutContent } from "../ai/ask-about-content";
import { getSharedItem, getSharedPlan } from "../library/shared-items";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { readName } from "../places/read-name";
import { changeClassPlan, saidSchema } from "./change-plan";
import { moveLinks, toClassContent } from "./own-plan";
import { onPlan } from "./plan-place";
import { seePlan } from "./see-plan";

/** Far more than anyone plans in a day, and a stop for a page that keeps asking. */
const MOST_A_DAY = 40;

const inputSchema = onPlan.extend({ revision: z.int().min(0), said: saidSchema });

export type PlanChangeAnswer =
  | { data: { revision: number }; status: "ready" }
  | { reason: "changedElsewhere" | "failed" | "notAboutThis" | "tooMany"; status: "refused" }
  | { status: "notFound" | "signedOut" };

const refused = (reason: Extract<PlanChangeAnswer, { status: "refused" }>["reason"]) =>
  ({ reason, status: "refused" }) as const;

/** What a model needs of the plan on screen. Null when it isn't theirs to change, or it moved on since. */
async function loadAsked(sent: z.output<typeof inputSchema>) {
  const seen = await askSchoolNow(seePlan, { sessionId: sent.sessionId });

  if (seen.status !== "ready") {
    return { status: seen.status === "signedOut" ? ("signedOut" as const) : ("notFound" as const) };
  }

  const plan = seen.data;

  if (!plan?.may.askAi || !plan.planId) {
    return { status: "notFound" as const };
  }

  const [shared, item] = await Promise.all([
    getSharedPlan(plan.planId),
    getSharedItem(plan.itemIds[0] ?? ""),
  ]);

  return shared && item
    ? { item, plan, shared, status: "ready" as const }
    : { status: "notFound" as const };
}

type Asked = Extract<Awaited<ReturnType<typeof loadAsked>>, { status: "ready" }>;

const MS_IN_A_MINUTE = 60_000;

function getClassMinutes({ ends, starts }: Asked["plan"], usual: number): number {
  return starts && ends
    ? (Date.parse(`1970-01-01T${ends}Z`) - Date.parse(`1970-01-01T${starts}Z`)) / MS_IN_A_MINUTE
    : usual;
}

async function askModel({ item, plan, shared }: Asked, said: string) {
  const { class: schoolClass, own } = plan;
  const { language, stage } = shared;
  const content = toClassContent({ content: shared.content, own });

  const read = (name: Record<string, string>) =>
    readName({ language, languages: schoolClass.languages, name });

  const { data } = await askAboutContent({
    ask: () =>
      changeSchoolClass({
        analytics: { contentScope: "personal", schoolId: schoolClass.school.id },
        asked: said,
        class: content.plan,
        grade: read(schoolClass.gradeName),
        item: {
          code: item.code ?? item.title,
          examples: null,
          explanation: null,
          text: item.text ?? item.title,
        },
        language,
        minutes: getClassMinutes(plan, content.minutes),
        room: schoolClass.room,
        stage: stage ?? "youngTeens",
        students: schoolClass.students,
        subject: read(schoolClass.subjectName),
      }),
    schoolId: schoolClass.school.id,
  });

  const changed = applyClassChange({ change: data, given: content.plan });

  // What was already gone stays gone: nobody asked for the paper back.
  return (
    changed && {
      ...changed,
      hasCheck: changed.hasCheck && content.hasCheck,
      hasWorksheet: changed.hasWorksheet && content.hasWorksheet,
      links: moveLinks({
        before: content.plan.steps,
        links: content.links,
        now: changed.plan.steps,
      }),
    }
  );
}

/**
 * "Shorter, outdoors, no paper": changes the school's own copy to what its teacher asked. The model says
 * what changes, code makes the class, and saving it checks again that nobody changed it meanwhile.
 */
export async function askPlanChange(sent: z.input<typeof inputSchema>): Promise<PlanChangeAnswer> {
  const { revision, said, sessionId } = inputSchema.parse(sent);
  const asked = await loadAsked({ revision, said, sessionId });

  if (asked.status !== "ready") {
    return { status: asked.status };
  }

  if (asked.plan.revision !== revision) {
    return refused("changedElsewhere");
  }

  const taken = await takeTry({
    key: `school-plan-change:${asked.plan.may.askAi}`,
    limit: MOST_A_DAY,
  });

  if (!taken) {
    return refused("tooMany");
  }

  const { data: content, error } = await safeAsync(() => askModel(asked, said));

  if (error) {
    // Nothing came of it, so it doesn't count.
    await returnTry(taken);
    reportFailure("A class plan couldn't be changed", { error: withoutPayload(error) });
    return refused("failed");
  }

  if (!content) {
    return refused("notAboutThis");
  }

  const saved = await changeSchool(changeClassPlan, { content, revision, said, sessionId });

  if (saved.status === "ready") {
    return { data: saved.data, status: "ready" };
  }

  return saved.status === "refused" && saved.reason === "changedElsewhere"
    ? refused("changedElsewhere")
    : refused("failed");
}

export const askToChangePlan = defineSchoolTask({
  input: inputSchema,
  name: "askToChangePlan",
  output: z.object({ revision: z.int() }),
  run: async (asked) => toTaskAnswer(await askPlanChange(asked)),
});
