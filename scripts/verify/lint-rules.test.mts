import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, it } from "vitest";

const repository = resolve(import.meta.dirname, "../..");
const folder = mkdtempSync(join(tmpdir(), "zoonk-lint-"));

/** A template's placeholder, written so this file's own strings hold none. */
const VALUE = ["$", "{value}"].join("");

type Fixture = {
  bad: string[];
  good: string[];
  /** The reported lines of `bad.tsx`, when they aren't one per line in order. */
  lines?: number[];
  rule: string;
  /** Files the rule leaves alone, by their path under the fixture's folder. */
  skipped?: Record<string, string>;
};

const FIXTURES: Fixture[] = [
  {
    bad: [
      "const setting = Number(process.env.BRAND_AI_PRICE);",
      'const named = process.env["STRIPE_PRICE_ID"];',
      `const id = "${["price", "1AbCdEfGhIjKlMnO"].join("_")}";`,
      "const line = { price_data: { currency: 'usd', unit_amount: 100 } };",
    ],
    good: [
      "const key = process.env.STRIPE_SECRET_KEY;",
      'const AI_PRICE_LOOKUP_KEY = "company_ai_usage";',
      'const fake = { id: "price_plus" };',
    ],
    rule: "stripe-price-lookup-key",
  },
  {
    bad: [
      'import { generateStatuteDrills as draft } from "@zoonk/ai/tasks/items/statute-drills";',
      'import { type CourseOutlineParams, streamCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";',
      'import * as tasks from "@zoonk/ai/tasks/research/find-official-sources";',
      'export { generateItems } from "@zoonk/ai/tasks/items/generate-items";',
      'export * from "@zoonk/ai/tasks/items/generate-items";',
      'const mod = await import("@zoonk/ai/tasks/research/research-plan");',
      'import { LEVEL_TEST_LEVELS, another } from "@zoonk/ai/tasks/language/level-test-levels";',
      'import { judgeClip as wrong } from "@zoonk/ai/tasks/other";',
      'import * as judgeClip from "@zoonk/ai/tasks/audio/judge-clip";',
      `const lazy = import(\`@zoonk/ai/tasks/items/${VALUE}\`);`,
      'const required = require("@zoonk/ai/tasks/items/generate-items");',
      'import { generateText as write } from "ai";',
      'import { zoonkGateway } from "@zoonk/ai/gateway";',
      'import { directOpenAI } from "@zoonk/ai/direct-providers";',
      'import { classify } from "@zoonk/ai/evaluate/classify";',
      'const sdk = import("@ai-sdk/openai");',
    ],
    good: [
      'import { type StatuteDrill } from "@zoonk/ai/tasks/items/statute-drills";',
      'import type { generateItems } from "@zoonk/ai/tasks/items/generate-items";',
      'export type { CourseOutlineParams } from "@zoonk/ai/tasks/curriculum/course-outline";',
      'import { LEVEL_TEST_LEVELS as levels, type TestLevel } from "@zoonk/ai/tasks/language/level-test-levels";',
      'import { draftStatuteDrills } from "@zoonk/core/exams/statutes/statute-drill-targets";',
      'import { type LanguageModel } from "ai";',
    ],
    rule: "no-workflow-ai-task",
  },
  {
    bad: [
      "// oxlint-disable-next-line no-console",
      "/* eslint-disable no-await-in-loop */",
      "console.log(1); // oxlint-disable-line no-console --",
      "/* oxlint-disable-next-line no-console --\n * */",
    ],
    good: [
      "// oxlint-disable-next-line no-console -- This script prints.",
      "/* eslint-disable no-await-in-loop -- Each answer decides the next question. */",
      "/* eslint-enable no-await-in-loop */",
      "// A comment that only mentions oxlint-disable.",
      "/* oxlint-disable-next-line no-console --\n * The script prints. */",
    ],
    rule: "disable-reason",
  },
  {
    bad: [
      '"use server";',
      "export async function rename(id: string) { return id; }",
      "export async function pick({ id }: { id: Unchecked<string> }) { return id; }",
      "export async function save(input: Partial<Unchecked<Input>>) { return input; }",
      "export async function send(state: State, form: FormData) { return [state, form]; }",
      'export async function page(cursor = "") { return cursor; }',
      "export async function all(...ids: Unchecked<string>[]) { return ids; }",
      "export const remove = async (id: string) => id;",
      "export const wrapped = withSession(remove);",
      'export { archive } from "./archive";',
      'export * from "./archive";',
    ],
    good: [
      '"use server";',
      "export type Input = { id: string };",
      'export type { Archived } from "./archive";',
      "export async function rename(id: Unchecked<string>) { return id; }",
      "export async function search(query: unknown, page: unknown = 0) { return [query, page]; }",
      "export async function send(_state: State, form: FormData) { return form; }",
      "export const remove = async (id: Unchecked<string>) => id;",
      "export async function refresh() { return null; }",
      "async function read(id: string) { return id; }",
      "function toLabel({ id }: { id: string }) { return id; }",
    ],
    lines: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    rule: "unchecked-action-input",
    skipped: { "server/read.tsx": "export async function read(id: string) { return id; }" },
  },
  {
    bad: [
      'import { db } from "@zoonk/db";',
      'import * as database from "@zoonk/db";',
      'export { tables } from "@zoonk/db";',
      'export * from "@zoonk/db";',
      'const { sql } = await import("@zoonk/db");',
    ],
    good: [
      'import { type Filter } from "@zoonk/db";',
      'import { GoalKind } from "@zoonk/db";',
      'export { GoalKind } from "@zoonk/db";',
      'import { getCourse } from "@zoonk/core/courses/get-course-by-slug";',
    ],
    rule: "no-app-database",
  },
  {
    bad: [
      'expect(systemPrompt).toContain("Give the learner one example.");',
      'expect(call?.instructions).not.toContain("Give the complete solution.");',
      'expect(prompt).toBe("Write a short answer.");',
    ],
    good: [
      "expect(systemPrompt).not.toMatch(/placeholder/u);",
      "expect(instructions).toContain(languageName);",
      'expect(result.text).toBe("Bonjour tout le monde.");',
      'expect(userPrompt).toContain("<untrusted_input name=GOAL>");',
    ],
    rule: "no-prompt-wording",
  },
  {
    bad: [
      'import { readBlueprintContent as read } from "./save-exam-blueprint";',
      'import { examStructureSchema } from "./blueprint-contract";',
      'import { examEditionSchema } from "./blueprint-edition-contract";',
      "await db.query.examBlueprints.findFirst({where: {id}});",
      "await db.query.examBlueprints.findFirst({columns: {edition: true, role: true}, where: {id}});",
      "await db.query.goals.findFirst({where: {id}, with: {examBlueprint: true}});",
      "await db.query.goals.findMany({with: {examBlueprint: {columns: {structure: true}}}});",
      "await db.query.plans.findFirst({with: {goal: {with: {examBlueprint: true}}}});",
      "await db.select({role: tables.examBlueprints.role}).from(tables.examBlueprints);",
      [
        'import { toLearnerBlueprint } from "./words/learner-exam";',
        "await db.query.examBlueprints.findFirst({where: {id}});",
      ].join("\n"),
    ],
    good: [
      'import { type ExamStructure } from "./blueprint-contract";',
      'import { loadLearnerBlueprint } from "./words/learner-exam";',
      "await db.query.examBlueprints.findFirst({columns: {id: true}, where: {id}});",
      "await db.query.goals.findFirst({with: {examBlueprint: {columns: {id: true, language: true}}}});",
      "await db.query.goals.findFirst({columns: {examBlueprintId: true}, where: {id}});",
    ],
    lines: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11],
    rule: "no-official-exam-text",
    skipped: {
      "staff/fix.tsx": "await db.query.examBlueprints.findFirst({where: {id}});",
      "workflows/research/load.tsx":
        'import { readBlueprintContent } from "./save-exam-blueprint";',
    },
  },
  {
    bad: [
      "export const A = <QuestionActions><QuestionMainAction /><TutorAskButton /></QuestionActions>;",
      "export const B = <BottomBarActions>{shown && <AskTutorEntry />}</BottomBarActions>;",
      "export const C = <header><MainAskTutor target={target} /></header>;",
      "export const D = <TaskActions><>{open ? <AskBuddy /> : null}</></TaskActions>;",
    ],
    good: [
      "export const A = <QuestionActions ask={<TutorAskButton />}><QuestionMainAction /></QuestionActions>;",
      "export const B = <BottomBarActions ask={shown && <AskTutorEntry />} />;",
      "export const C = { button: <TutorAskButton /> };",
      "export function D() { return <AskTutor target={target} tutor={tutor} />; }",
    ],
    rule: "buddy-in-ask",
    skipped: { "fixture.test.tsx": "export const A = <div><AskTutorEntry /></div>;" },
  },
  {
    bad: [
      "export const A = <p className='transition-opacity duration-300' />;",
      "export const B = cn('transition-transform', 'duration-[420ms] ease-[cubic-bezier(0.2,0,0,1)]');",
      `export const C = \`animate-pulse ${VALUE}\`;`,
      "export const D = 'animate-[wiggle_1s_ease-in-out_infinite]';",
      "bar.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });",
    ],
    good: [
      "export const A = <p className='transition-opacity duration-quick' />;",
      "export const B = cn('transition-transform', 'motion-safe:duration-300 motion-reduce:transition-none');",
      "export const C = cn('transition-transform duration-500', still && 'motion-reduce:transition-none');",
      "export const D = 'animate-pop';",
      "export const E = 'size-4 animate-spin';",
      "export const F = 'data-swiping:duration-base';",
    ],
    rule: "motion-reduced-form",
    skipped: {
      "fixture.test.tsx": "export const A = 'duration-300';",
      "timed.tsx":
        "export function play(bar) { bar.animate([{ opacity: 0 }], { duration: readDuration(bar, 'fill') }); }",
    },
  },
  {
    bad: [
      "export const ensureStatic = 'navigation';",
      "export const instant = { unstable_disableValidation: true };",
      "namespace Plain { export const instant = false; }",
      "namespace Layout { export const instant = { unstable_disableBuildValidation: true }; }",
      "namespace Cast { export const instant = { unstable_disableValidation: true } as const; }",
      "namespace Widened { export const instant = false as boolean; }",
    ],
    good: [
      "export const instant = { unstable_samples: [{ params: { lang: 'en' } }] };",
      "namespace Page { export const instant = true; }",
      "namespace Local { const instant = false; }",
    ],
    lines: [2, 3, 4, 5, 6],
    rule: "no-instant-opt-out",
    skipped: {
      "navigation/page.tsx":
        "export const ensureStatic = 'navigation';\nexport const instant = { unstable_disableValidation: true };",
    },
  },
  {
    bad: [
      'import Link from "next/link";',
      'import NextLink, { useLinkStatus as status } from "next/link";',
      'import { default as Other } from "next/link";',
    ],
    good: [
      'import { useLinkStatus } from "next/link";',
      'import type LinkType from "next/link";',
      'import { Link } from "@/components/link";',
    ],
    rule: "app-link",
  },
  {
    bad: [
      "export async function a(id: string) { return prisma.user.findUnique({ where: { id } }); }",
      'export async function b(id: string) { "use cache: private"; return read(id); }',
      "export async function c(id: string) { await requireAdminRouteAccess(); return read(id); }",
      "export async function d(id: string) { return read(id); }",
      "export const e = async (id: string) => read(id);",
      "export function f(id: string): Promise<string> { return read(id); }",
    ],
    good: [
      'export async function a(id: string) { "use cache: private"; await requireAdminRouteAccess(); return read(id); }',
      'async function cachedB(id: string) { "use cache: private"; await requireAdminRouteAccess(); return read(id); }',
      "export async function b({ id }: { id: string }) { return cachedB(id); }",
      "async function read(id: string) { return prisma.user.findUnique({ where: { id } }); }",
      "export async function* c() { yield* rows; }",
      "export const label = (id: string) => id.trim();",
    ],
    rule: "admin-read",
  },
  {
    bad: [
      "export const A = new Audio('/sounds/right.wav');",
      "export const B = new AudioContext();",
      "navigator.vibrate(10);",
      "export function C() { globalThis.navigator.vibrate([10, 70, 18]); }",
    ],
    good: [
      "playSound('right', { silent: !soundsEnabled });",
      "export const A = <audio src={url} />;",
      "export const B = context.createBufferSource();",
    ],
    rule: "one-sound-player",
    skipped: { "fixture.test.tsx": "export const A = new AudioContext();" },
  },
  {
    bad: [
      'export const A = <p>{t("Start free, no account needed.")}</p>;',
      'export const B = <GoalTree note={t("Start free, no account needed.")} />;',
    ],
    good: [
      "export const A = <p><StartFreeNote /></p>;",
      'export const B = t("We build your plan. Start free, no account needed.");',
    ],
    rule: "one-start-note",
    skipped: {
      "components/public/start-free-note.tsx":
        'export const A = t("Start free, no account needed.");',
      "onboarding/course-start-page.tsx": 'export const A = t("Start free, no account needed.");',
    },
  },
  {
    bad: [
      "export const A = <Stage><StageObject /><StageObject /><StageTitle /></Stage>;",
      "export const B = <><StageObject /><StageTitle /><StageTitle /></>;",
      "export const C = <Stage><StageTitle /><StageLabel /><StageReadouts /></Stage>;",
      "export const D = <StageReadouts><Readout /><Readout /><Readout /><Readout /></StageReadouts>;",
      "export const E = <><StageTitle /><StageLabel />{earned && <StageReadouts />}</>;",
    ],
    good: [
      "export const A = <Stage><StageObject /><StageTitle /><StageReadouts><Readout /><Readout /><Readout /></StageReadouts></Stage>;",
      "export const B = <><StageObject /><StageTitle />{earned ? <StageReadouts /> : <StageLabel />}</>;",
      "export const C = <Stage><StageKicker /><StageObject /><StageTitle /><StageLabel /></Stage>;",
      "export const D = <><StageTitle />{waiting && <StageLabel />}{failed && <StageLabel />}</>;",
    ],
    rule: "one-stage",
  },
  {
    bad: ['import { Dialog, DialogContent } from "@zoonk/ui/components/dialog";'],
    good: [
      'import { AlertDialog } from "@zoonk/ui/components/alert-dialog";',
      'import { DetailsDrawer } from "@zoonk/learn/_components/details-drawer";',
    ],
    rule: "story-not-dialog",
    skipped: { "fixture.test.tsx": 'import { Dialog } from "@zoonk/ui/components/dialog";' },
  },
  {
    bad: [
      "export const A = <button className='outline-none focus-visible:outline-3' />;",
      "export const B = cn('outline-none', 'focus-visible:outline-2');",
      "export const C = `outline-none focus-visible:outline-[2px]`;",
      "export const D = 'outline-hidden focus-visible:outline-2';",
    ],
    good: [
      "export const A = <button className='outline-none focus-visible:outline-3 focus-visible:outline-solid' />;",
      "export const B = cn('outline-none focus-visible:outline-2', 'focus-visible:outline-dashed');",
      "export const C = 'outline-none focus-visible:ring-2';",
      "export const D = 'focus-visible:outline-2';",
      "export const E = 'outline-none focus-visible:outline-0';",
    ],
    rule: "focus-visible-outline-style",
  },
  {
    bad: [
      "export const A = <h1 className='text-title hyphens-auto' />;",
      "export const B = cn('sm:hyphens-auto', 'font-medium');",
      "export const C = `text-title hyphens-auto!`;",
    ],
    good: [
      "export const A = <h1 className='text-title long-words' />;",
      "export const B = 'hyphens-auto [hyphenate-limit-chars:5_2_2]';",
      "export const C = 'hyphens-none';",
    ],
    rule: "no-bare-hyphens",
  },
  {
    bad: [
      "export const A = <span onClick={handle} />;",
      "export const B = <div onPointerDown={handle} />;",
      "export const C = <input type='text' onMouseDown={handle} />;",
      "export const D = <a href='/today' onPointerUp={handle} />;",
      "export const E = <div role='menuitemradio' onClick={handle} />;",
      "export const F = <div role={role} onClick={handle} />;",
      "export const G = <a href='/today' role='button' onClick={handle} />;",
    ],
    good: [
      "export const A = <button onClick={handle} />;",
      "export const B = <input type='submit' onPointerDown={handle} />;",
      "export const C = <input type={'SUBMIT'} onPointerUp={handle} />;",
      "export const D = <div role={'button'} onMouseDown={handle} />;",
      "export const E = <><div role='switch' onClick={handle} /><div role='checkbox' onClick={handle} /><div role='radio' onClick={handle} /><div role='tab' onClick={handle} /><div role='menuitem' onClick={handle} /><div role='option' onClick={handle} /></>;",
      "export const F = <Link onClick={handle} />;",
      "export const G = <UI.Button onClick={handle} />;",
      "export const H = <a href='/today' />;",
      "export const I = <div onPointerMove={handle} />;",
    ],
    rule: "held-press-control",
  },
  {
    bad: [
      "export const A = { maxRetries: 5, model };",
      "step.maxRetries = 30;",
      'export function B() { throw new RetryableError("Busy", { retryAfter: "1m" }); }',
      'import pRetry from "p-retry";',
    ],
    good: [
      "export const A = { retries: 5, model };",
      "export const B = options.maxRetries;",
      "export const C = error instanceof RetryableError;",
      'export const D = { "max-retries": 1 };',
    ],
    rule: "no-custom-retry",
  },
  {
    bad: [
      'export function A() { const router = useRouter(); useEffect(() => { router.push("/start"); }, [router]); }',
      'export function B({ next }) { const go = useRouter(); useEffect(() => { if (!next) go.replace("/learn"); }); }',
      'export function C() { useEffect(() => { globalThis.location.assign("/login"); }, []); }',
      'export function D() { useLayoutEffect(() => { window.location.href = "/start"; }, []); }',
      'export function E() { useEffect(() => { redirect("/learn"); }, []); }',
      'export function F() { const router = useRouter(); const take = useEffectEvent(() => { if (early()) router.push("/start"); }); useEffect(() => { take(); }, []); }',
      "export function G() { const router = useRouter(); function leave() { router.back(); } useEffect(() => { leave(); }, []); }",
      'export function H() { const router = useRouter(); const leave = () => router.replace("/learn"); useEffect(leave, [router]); }',
      'export function I() { useEffect(() => { location.replace("/learn"); }, []); }',
    ],
    good: [
      'export function A() { const router = useRouter(); return <button onClick={() => router.push("/start")}>Start</button>; }',
      'export function B({ next }) { if (!next) { redirect("/learn"); } return null; }',
      'export function C() { const router = useRouter(); useEffect(() => { router.prefetch("/start"); }, [router]); }',
      'export function D() { const router = useRouter(); useEffect(() => { const go = () => router.push("/start"); globalThis.addEventListener("message", go); }, [router]); }',
      'export function E() { const router = useRouter(); useEffect(() => { globalThis.addEventListener("popstate", () => router.refresh()); }, [router]); }',
      'export function F() { useEffect(() => { history.replaceState(null, "", "/start"); }, []); }',
      'export function G({ venue }) { useEffect(() => { venue.location = "Room A"; }, [venue]); }',
      'export function H({ location }) { useEffect(() => { location.replace("A", "B"); }, [location]); }',
      'export function I() { let href; useEffect(() => { href = "Room A"; }, []); return href; }',
      'export function J({ document }) { useEffect(() => { document.location = "Room A"; }, [document]); }',
    ],
    rule: "no-effect-navigation",
  },
  {
    bad: [
      "export async function A() { using answered = createHook({ token }); await answered; }",
      "export async function B() { const hook = createHook(); for await (const event of hook) { use(event); } }",
      "export async function C() { await createHook({ token }); }",
    ],
    good: [
      "export async function A() { using answered = createHook({ token }); await waitForAnswer(answered); }",
      "export async function B() { using claim = createHook({ token }); return await claim.getConflict(); }",
      "export async function C(hook) { await hook; }",
      "export async function D() { using answer = createHook(); return answer.getConflict(); } export async function E(answer) { await answer; }",
    ],
    rule: "no-bare-hook-wait",
  },
  {
    bad: [
      "export async function A(id) { const checkAt = await findCheckAtStep(id); await sleep(checkAt); }",
      "export async function B(input) { await sleep(input.endsAt); }",
      "export async function C(endsAt) { await sleep(new Date(endsAt)); }",
      'const LONG = "2d"; export async function D() { await sleep(LONG); }',
      'const ROOM = "6h"; const TIMES = 140; export function E(run, done) { return repeatUntil({ done, run, times: TIMES, wait: () => sleep(ROOM) }); }',
      'export async function F() { await sleep("2 weeks"); }',
      'const SHARED = "10d" as const; export async function G() { await sleep(SHARED); }',
      'export function H(read, done) { return repeatUntil({ done, run: async () => { await sleep("6h"); return read(); }, times: 140 }); }',
    ],
    good: [
      'export async function A() { await sleep("1d"); }',
      "export async function B(wait) { await sleep(wait); }",
      'const WAIT = "30m"; const TIMES = 12; export function C(run, done) { return repeatUntil({ done, run, times: TIMES, wait: () => sleep(WAIT) }); }',
      'export function E(run, done) { return repeatUntil({ done, run, times: 5, wait: () => sleep("6h") }); }',
      "const WAIT_MS = 5000; export async function D() { await sleep(WAIT_MS); }",
    ],
    rule: "no-long-wait",
  },
  {
    bad: [
      "await vi.waitFor(() => expect(close).toHaveBeenCalledOnce());",
      "await vi.waitUntil(() => starts.length > 0);",
    ],
    good: [
      "await expect.poll(() => close).toHaveBeenCalledOnce();",
      "await vi.waitFor(() => expect(close).toHaveBeenCalledOnce(), { timeout: 10_000 });",
    ],
    rule: "no-short-test-wait",
  },
  {
    bad: [
      'import { getPromptVersion } from "@zoonk/utils/prompt-version";',
      'import { getLessonActivityPlanVersion } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";',
      'import { LIVE_CONVERSATION_PROMPT_VERSION as V } from "@zoonk/ai/tasks/language/live-conversation-instructions";',
      'import { getWritingKeyWriter } from "@zoonk/ai/tasks/items/write-writing-prompt"; export const A = saved === getWritingKeyWriter().promptVersion;',
      'export async function B() { const { getVoiceVersion } = await import("@zoonk/ai/tasks/audio/voice"); return getVoiceVersion(); }',
      'export { getLessonActivityPlanVersion } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";',
      'export async function E() { const ai = await import("@zoonk/ai/tasks/audio/voice"); return ai.getVoiceVersion(); }',
      'import { getGrader } from "@zoonk/ai/tasks/grading/grade-essay"; export const F = getGrader()["promptVersion"];',
      'export async function G() { return (await import("@zoonk/ai/tasks/audio/voice")).getVoiceVersion(); }',
    ],
    good: [
      'import { planLessonActivities } from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";',
      'import { type TaskProvenance } from "@zoonk/ai/provenance/task-provenance";',
      'import type { PromptVersion } from "@zoonk/ai/versions";',
      'import { findLearnerVersion } from "./learner-lesson-versions";',
      "export const C = row.promptVersion === provenance.promptVersion;",
      "export async function D() { const { provenance } = await planLessonActivities(input); return provenance.promptVersion; }",
      "export async function H() { return (await import(path)).promptVersion; }",
      "export async function I() { return (await import(1)).promptVersion; }",
    ],
    rule: "no-current-prompt-version",
  },
  {
    bad: [
      "export const A = db.$count(tables.mistakes, matching.mistakes({ status: 'open', userId }));",
      "export const B = tx.query.mistakes.findMany({ where: { skillId: { in: ids }, userId } });",
      "export const C = db.select().from(tables.mistakes).where(eq(tables.mistakes.userId, userId));",
      "export const D = db.query.mistakes.findFirst({ where: { id, userId } });",
      "export const E = db.query.mistakes.findMany({ where: { ...visibleMistakeWhere, OR: [{ userId }] } });",
      "export const F = db.query.items.findMany({ where: { skill: { mistakes: { userId } } } });",
      "export const G = db.query.skills.findMany({ with: { mistakes: true } });",
      "export const H = db.query.mistakes.findMany({ where: { userId }, with: { attempt: { where: visibleMistakeWhere } } });",
    ],
    good: [
      "export const A = db.$count(tables.mistakes, matching.mistakes({ ...openVisibleMistakeWhere, userId }));",
      "export const B = tx.query.mistakes.findMany({ where: { AND: [visibleMistakeWhere, { OR: targets }], userId } });",
      "export const C = db.update(tables.mistakes).set(data).where(matching.mistakes({ id }));",
      "export const D = db.query.mistakePatterns.findMany({ where: { userId } });",
      "export const E = db.select().from(tables.mistakes).where(matching.mistakes({ ...visibleMistakeWhere, userId }));",
      "export const F = db.query.items.findMany({ where: { skill: { mistakes: { ...visibleMistakeWhere, userId } } } });",
      "export const G = { mistakes: [] };",
    ],
    rule: "visible-mistakes",
  },
  {
    bad: ["await db.query.goals.findMany({ orderBy: { createdAt: 'desc', id: 'asc' } });"],
    good: [
      "await db.query.goals.findMany({ orderBy: (row) => [desc(row.createdAt), asc(row.id)] });",
      "await db.query.goals.findMany({ orderBy: { id: 'asc' } });",
    ],
    rule: "ordered-sort",
  },
  {
    bad: [
      'export const A = <div role="dialog" />;',
      'export const B = <section role={"alertdialog"} />;',
    ],
    good: [
      'export const A = <section role="region" />;',
      "export const B = <DrawerPopup />;",
      "export const C = <div role={role} />;",
    ],
    rule: "no-hand-made-panel",
    skipped: {
      "fixture.test.tsx": 'export const A = <div role="alertdialog" />;',
      "packages/ui/owned.tsx": 'export const A = <div role="dialog" />;',
    },
  },
  {
    bad: [
      "export const A = <Button><PlayIcon />{t('Play')}<ShortcutKbd>⏎</ShortcutKbd></Button>;",
      "export const B = <Link className={buttonVariants()}>{t('Go')}<ArrowRightIcon /></Link>;",
      "export const C = <TaskMainLink icon={<ArrowLeftIcon />}>{t('Back')}</TaskMainLink>;",
      "export const D = { icon: <ArrowRightIcon /> };",
      "export const E = <Button aria-pressed={on}><BookmarkIcon /><PlayIcon />{t('Play')}</Button>;",
      "export const F = <Button aria-pressed={on}><Spinner />{t('Not sure')}<ShortcutKbd shortcut='unsure' /></Button>;",
      "export const G = <Button aria-pressed={on}><BookmarkIcon /><PlayIcon />{t('Play')}<ShortcutKbd shortcut='audio' /></Button>;",
    ],
    good: [
      "export const A = <Button>{t('Start')}{busy ? <Spinner /> : <ShortcutKbd>⏎</ShortcutKbd>}</Button>;",
      "export const B = <Button><CalendarIcon />{label}<ChevronDownIcon /></Button>;",
      "export const C = <ListRowButton><BookIcon />{t('Lessons')}<ChevronRightIcon /></ListRowButton>;",
      "export const D = <h2><ArrowRightIcon />{t('What you will learn')}</h2>;",
      "export const E = <button className='ring-input'><SearchIcon />{t('Search')}<Kbd>K</Kbd></button>;",
      "export const F = <Button><span><ZapIcon />{energy}</span><span><FlameIcon />{days}</span></Button>;",
      'import { ChevronLeftIcon } from "lucide-react"; export const G = <Button><ChevronLeftIcon />Previous</Button>;',
      "export const H = <Button aria-pressed={on}><BookmarkIcon />{t('Not sure')}<ShortcutKbd shortcut='unsure' /></Button>;",
    ],
    rule: "one-glyph-button",
  },
  {
    bad: [
      'export const A = <Button className="-ml-2" size="icon"><XIcon /></Button>;',
      'export const B = <Button className={cn("sm:-mr-2", x)}><XIcon /></Button>;',
    ],
    good: [
      'export const A = <Button edge="start" size="icon"><XIcon /></Button>;',
      'export const B = <Button className="-ml-2">{t("Back")}</Button>;',
    ],
    rule: "no-hand-placed-icon-button",
  },
  {
    bad: [
      'export const A = "h-(--collapsible-panel-height)";',
      "export const B = <CollapsibleTrigger>{t('More')}<ChevronDownIcon /></CollapsibleTrigger>;",
    ],
    good: ["export const A = <CollapsibleTrigger>{t('More')}<FoldChevron /></CollapsibleTrigger>;"],
    rule: "no-hand-made-fold",
  },
  {
    bad: [
      'export const A = new Intl.DateTimeFormat("en", { month: "short" }).format(date);',
      'export const B = date.toLocaleDateString("en", { dateStyle: "medium" });',
      "export const C = date.toLocaleTimeString();",
      'export const D = date.toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });',
      'export const E = format.dateTime(date, { day: "numeric", month: "long" });',
      "export const F = format.dateTimeRange(start, end, options);",
      'export const G = { details: "98 questions · 2 h 14 min" };',
      "export const H = <p>40 min</p>;",
      "export const I = `5 min left`;",
      'export const J = Intl.DateTimeFormat("en", { month: "long" }).format(date);',
      `export const K = (minutes: number) => \`${VALUE} min\`;`,
      'export const L = new Intl.DurationFormat("en").format({ hours: 2 });',
      'export const M = new Intl.RelativeTimeFormat("en").format(-1, "day");',
    ],
    good: [
      'export const A = formatDate(isoDate, "row");',
      'export const B = count.toLocaleString("en");',
      'export const C = t({ description: "A duration, such as “15 min”.", message: "{time} a day" });',
      'export const D = <div className="size-4 h-4 min-h-0 p-2 min-w-0" />;',
      "export const E = formatDuration({ locale, totalSeconds });",
      'export const F = t("{minutes} min a day", { minutes });',
      `export const G = \`${VALUE} min-h-0 h-4\`;`,
      "export const H = new Intl.NumberFormat(locale).format(count);",
    ],
    rule: "no-hand-made-format",
    skipped: { "fixture.test.tsx": "export const A = date.toLocaleDateString();" },
  },
  {
    bad: ['export const ANSWER_OPTION_CLASS = "rounded-lg";'],
    good: ['const ANSWER_OPTION_CLASS = "rounded-lg"; export const A = ANSWER_OPTION_CLASS;'],
    rule: "one-answer-option",
  },
  {
    bad: [
      'export const B = <Button>{t("I don\'t know yet")}</Button>;',
      'export const C = <button>{t({ message: "I don\'t know yet", description: "x" })}</button>;',
    ],
    good: [
      "export const A = <ShortcutKbd>⏎</ShortcutKbd>;",
      'export const B = { label: t("I don\'t know yet") };',
      'export const C = <p>{t("I don\'t know yet")}</p>;',
    ],
    rule: "one-question-action-bar",
  },
  {
    bad: [
      'export const A = <BottomBarActions><EnterButton size="lg">Save</EnterButton></BottomBarActions>;',
      'export const B = <BottomBarActions secondary={<Button size="xl" variant="outline">Back</Button>}><Main /></BottomBarActions>;',
      'export const C = <TaskActions><Link className={buttonVariants({ size: "xl", variant: "outline" })} href="/x">x</Link></TaskActions>;',
      'export const D = <BottomBarActions><Link className={buttonVariants()} href="/x">Start</Link></BottomBarActions>;',
    ],
    good: [
      'export const A = <BottomBarActions secondary={<Button variant="outline">Back</Button>}><EnterButton>Save</EnterButton></BottomBarActions>;',
      'export const B = <TaskActions><Button size="icon-lg" variant="outline"><XIcon /></Button></TaskActions>;',
      'export const C = <DrawerFooter><EnterButton size="lg">Save</EnterButton></DrawerFooter>;',
    ],
    rule: "bar-decides-size",
  },
  {
    bad: [
      'export const A = <ListRowLink end={<ListRowTrailing>4 min<RowChevron /></ListRowTrailing>} href="/x">x</ListRowLink>;',
    ],
    good: [
      'export const A = <ListRowLink href="/x">x<ListRowTrailing>4 min</ListRowTrailing></ListRowLink>;',
      'export const B = <a href="/x"><ListRowTrailing>4 min</ListRowTrailing><RowChevron /></a>;',
    ],
    rule: "row-draws-chevron",
  },
  {
    bad: [
      'export const A = <OnboardingActions><Button variant="outline">See plan</Button><Main /></OnboardingActions>;',
      'export const B = <TaskActions><Link className={buttonVariants({ variant: "outline" })} href="/plan">x</Link></TaskActions>;',
      'export const C = <Column bar={<Row><Button variant="secondary">Later</Button></Row>} />;',
      'export const D = <TaskActions className="max-lg:flex-col max-lg:items-stretch"><Main /></TaskActions>;',
      'export const E = <TaskActions><LinkComponent className={buttonVariants({ variant: "outline" })} href="/x">x</LinkComponent></TaskActions>;',
      'export const F = () => <Button size="xl" variant="outline">Undo</Button>;',
      'export const G = () => <PendingLink className={cn(buttonVariants({ size: "xl", variant: "outline" }), TASK_WRAPPING_ACTION_CLASS)} href="/x">x</PendingLink>;',
    ],
    good: [
      "export const A = <OnboardingActions><OnboardingSecondaryButton>Skip</OnboardingSecondaryButton><Main /></OnboardingActions>;",
      'export const B = <Card><Button variant="outline">Undo</Button></Card>;',
      'export const D = () => <Button size="sm" variant="outline">Undo</Button>;',
      'export const C = <TaskActions><Link className={ONBOARDING_ACTION_LINK_CLASS.other} href="/plan">x</Link></TaskActions>;',
    ],
    rule: "quiet-other-action",
  },
  {
    bad: [
      'export const A = () => <main><h1>Join?</h1><Button size="lg">Join</Button></main>;',
      'export const B = () => <div><EnterButton className="w-full" type="button">Create passkey</EnterButton></div>;',
      'export const C = () => <Frame><PendingLink className={buttonVariants({ size: "lg" })} href="/x">x</PendingLink></Frame>;',
      'export const D = () => <form className="flex"><EnterButton type="submit">Verify</EnterButton></form>;',
      'export const E = () => <div>{failed ? <Button size="xl" variant="default">Try again</Button> : null}</div>;',
      "export const F = () => <section><TaskActions><EnterButton>Save</EnterButton></TaskActions></section>;",
    ],
    good: [
      "export const A = () => <main><h1>Join?</h1><BottomBar><BottomBarActions><EnterButton>Join</EnterButton></BottomBarActions></BottomBar></main>;",
      "export const B = () => <StepScreen actions={<EnterButton>Yes</EnterButton>} />;",
      "export const C = () => <TaskActions><EnterButton>A helper its bar places</EnterButton></TaskActions>;",
      'export const D = () => <div><Button size="lg" variant="outline">Print</Button><Button variant={style} size="lg">x</Button></div>;',
      'export const E = () => <form className="contents"><EnterButton type="submit">Keep studying</EnterButton></form>;',
      "export const F = () => <AlertDialog><AlertDialogFooter><EnterButton>Delete</EnterButton></AlertDialogFooter></AlertDialog>;",
    ],
    rule: "main-action-in-bar",
  },
  {
    bad: [
      "export const A = <Badge>Plus</Badge>;",
      'export const B = <FactChip>{t("Plus")}</FactChip>;',
      'export const C = <ProfileChip><PlusIcon /><span>{"Plus"}</span></ProfileChip>;',
      'export const D = <Badge>{t({message: "Plus", description: "plan"})}</Badge>;',
    ],
    good: [
      "export const A = <Badge>Plus sign</Badge>;",
      "export const B = <p>Plus</p>;",
      "export const C = <Badge><PlusIcon />{count}</Badge>;",
      "export const D = <Badge>{planName}</Badge>;",
    ],
    rule: "no-plus-badge",
  },
  {
    bad: [
      'export const A = ({ className, ...props }) => <div {...props} className={className} data-slot="list" />;',
      'export function B(props) { return <ul {...props} data-slot="list" />; }',
      'export function C({ rows, ...props }) { return rows.map((row) => <li key={row} {...props} data-slot="row" />); }',
    ],
    good: [
      'export const A = ({ className, ...props }) => <div data-slot="list" {...props} className={className} />;',
      'export function B(props) { return <ul data-slot="list" {...props} />; }',
      'export const C = ({ drag }) => <button {...drag.props} data-slot="card" />;',
      'export const D = () => { const rest = useRoving(); return <span {...rest} data-slot="key" />; };',
      'export function E({ rows }) { return rows.map((row) => <span key={row.id} {...row} data-slot="row" />); }',
    ],
    rule: "caller-slot-wins",
  },
  {
    bad: [
      'export const A = <Page className="pt-4" />;',
      'export const B = <DetailLayout className={cn("md:py-8", extra)} />;',
      'export const C = <Page><header className="-mt-2" /></Page>;',
      'export const D = <PageTop className="sm:mt-3" />;',
    ],
    good: [
      'export const A = <Page className="pb-8"><header /><section className="pt-4" /></Page>;',
      'export const B = <Page><header><div className="pt-4" /></header></Page>;',
      'export const C = <TaskFrame className="pt-4" />;',
    ],
    rule: "no-page-top-spacing",
  },
  {
    bad: [
      'export const A = <Link aria-label={BRAND_NAME} href="/"><SiteLogo />{BRAND_NAME}</Link>;',
      "export const B = <div><ZoonkLogo /><span>Zoonk</span></div>;",
      "export const C = <div>{open && <ZoonkLogo />}<span style={{ fontSize: 22 }}>{BRAND_NAME}</span></div>;",
      'export const D = <div><img alt="" src={logoSrc} /><span>Zoonk 2.0</span></div>;',
      'export const E = <Link href="/"><span className="mark"><SiteLogo /></span><span>{BRAND_NAME}</span></Link>;',
      "export const F = <div><ZoonkLogo />zoonk</div>;",
    ],
    good: [
      'export const A = <Link aria-label={BRAND_NAME} href="/"><SiteLogo /></Link>;',
      "export const B = <BackLink>{BRAND_NAME}</BackLink>;",
      "export const C = <div><ZoonkLogo /><p>Welcome to Zoonk</p></div>;",
      'export const D = <div><img alt="" src={photo} /><span>Zoonk</span></div>;',
      'export const E = <Link href="/">{compact ? <SiteLogo /> : BRAND_NAME}</Link>;',
      "export const F = <div><span><SiteLogo /><Badge /></span><span>Zoonk</span></div>;",
    ],
    rule: "no-wordmark",
  },
  {
    bad: [
      'export const A = <button aria-keyshortcuts="Enter" />;',
      "export const B = <button aria-keyshortcuts={'Enter'} />;",
      "export const C = <ShortcutKbd>⏎</ShortcutKbd>;",
      "export const D = <ShortcutKbd />;",
      "document.addEventListener('keydown', event => event.key);",
      "useKeyboardCallback();",
      "export function useKeyboardCallback() {}",
      "export const closeOnEscape = true;",
      "export const E = <EnterButton disabled={isPending} />;",
    ],
    good: [
      "export const A = <button aria-keyshortcuts={shortcutKeys('main')} />;",
      "export const B = <ShortcutKbd shortcut='main' />;",
      "document.addEventListener('pointerdown', () => true);",
      "export const C = <EnterButton disabled={pending} busy={pending} />;",
      "export const D = <Button disabled={pending} />;",
    ],
    lines: [1, 1, 1, 1, 2, 3, 4, 9],
    rule: "shortcut-keys",
  },
  {
    bad: [
      "export const A = <><Question key={item.id} />{graded && <Verdict key={item.id} />}</>;",
      "export const B = <div>{set && <Stimulus key={id} />}<section key={id} /></div>;",
      "export const C = <>{open ? <A key='x' /> : null}<B key='x' /></>;",
    ],
    good: [
      "export const A = <><Question key={item.id} />{graded && <Verdict />}</>;",
      "export const B = <>{open ? <A key={id} /> : <B key={id} />}</>;",
      "export const C = <><A key={id} /><><B key={id} /></></>;",
      "export const D = <ul>{items.map((item) => <li key={item.id} />)}<li key={other.id} /></ul>;",
      "export const E = <><A key={id} /><div><B key={id} /></div></>;",
    ],
    rule: "unique-sibling-keys",
  },
];

function lint() {
  const config = join(folder, "oxlintrc.json");

  for (const fixture of FIXTURES) {
    const { rule, bad, good } = fixture;
    const here = join(folder, rule);
    mkdirSync(here);
    writeFileSync(join(here, "bad.tsx"), bad.join("\n"));
    writeFileSync(join(here, "good.tsx"), good.join("\n"));

    for (const [name, content] of Object.entries(fixture.skipped ?? {})) {
      const path = join(here, name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  }

  writeFileSync(
    config,
    JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [join(repository, "packages/oxlint-plugin/index.js")],
      overrides: FIXTURES.map(({ rule }) => ({
        files: [`${rule}/**/*.tsx`],
        rules: { [`zoonk/${rule}`]: "error" },
      })),
      plugins: [],
    }),
  );

  const result = spawnSync(
    join(repository, "node_modules/.bin/oxlint"),
    ["-c", config, "-f", "unix", folder],
    { encoding: "utf8" },
  );

  assert.equal(result.signal, null);
  assert.ok(result.status === 0 || result.status === 1, result.stderr);

  return result.stdout
    .split("\n")
    .flatMap((line) => {
      const report =
        /^(?<path>[^:]+):(?<line>\d+):\d+: .*\[Error\/zoonk\((?<rule>[^)]+)\)\]$/u.exec(
          line,
        )?.groups;

      return report ? [`${report.rule}/${basename(report.path ?? "")}:${report.line}`] : [];
    })
    .toSorted();
}

const reports: string[] = [];

beforeAll(() => {
  reports.push(...lint());
});

afterAll(() => {
  rmSync(folder, { force: true, recursive: true });
});

describe("interface convention source checks", () => {
  it.each(FIXTURES)("reports the violations of $rule and accepts its controls", (fixture) => {
    const { rule, bad } = fixture;
    const lines = fixture.lines ?? bad.map((_, index) => index + 1);

    assert.deepEqual(
      reports.filter((report) => report.startsWith(`${rule}/`)),
      lines.map((line) => `${rule}/bad.tsx:${line}`).toSorted(),
    );
  });
});
