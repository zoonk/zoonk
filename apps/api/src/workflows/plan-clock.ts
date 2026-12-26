import { getWritable, sleep } from "workflow";
import { getRun } from "workflow/api";

export type Mode = "split" | "joined" | "narrow" | "prime" | "solo";
type Sample = { at: number; boot: number; cap: string; region: string };

const timing = {
  assign: 50,
  check: 310,
  choice: 400,
  course: 4200,
  graph: 22_500,
  initial: 75,
  lookup: 15,
  mark: 20,
  opening: 8500,
  progress: 40,
  save: 450,
  scope: 1900,
  terms: 4500,
  validate: 1100,
};

async function delayStep(ms: number): Promise<Sample> {
  "use step";
  const at = Date.now();
  const boot = Math.round(at - process.uptime() * 1000);

  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

  return {
    at,
    boot,
    cap: process.env.WORKFLOW_MAX_INLINE_STEPS ?? "default",
    region: process.env.VERCEL_REGION ?? "local",
  };
}

async function publishStep(result: object) {
  "use step";
  const writer = getWritable<string>().getWriter();

  await writer.write(
    `${JSON.stringify({
      ...result,
      plan: ["Rhythm", "Melody", "Harmony"],
      published: Date.now(),
    })}\n`,
  );

  await writer.close();
}

async function checkTopic() {
  await delayStep(30);
  await delayStep(timing.check);
  await delayStep(timing.mark);
}

export async function clockResearch() {
  "use workflow";
  const first = await delayStep(timing.assign);
  await checkTopic();
  await delayStep(timing.mark);
  return first;
}

async function readStep(id: string) {
  "use step";
  const run = getRun<Sample>(id);
  const status = await run.status;

  if (status === "failed" || status === "cancelled") {
    throw new Error("Research failed");
  }

  return status === "completed" ? run.returnValue : null;
}

async function waitForTopic(id: string): Promise<Sample | null> {
  const sample = await readStep(id);

  if (sample) {
    return sample;
  }

  await sleep("3s");
  return waitForTopic(id);
}

async function initialReads() {
  await delayStep(timing.lookup);
  await delayStep(timing.lookup);
  await delayStep(timing.initial);
  await delayStep(timing.lookup);
}

async function decisions(remaining: number): Promise<Sample[]> {
  const batch = await Promise.all(
    Array.from({ length: Math.min(remaining, 3) }, () => delayStep(timing.choice)),
  );

  return remaining <= 3 ? batch : [...batch, ...(await decisions(remaining - 3))];
}

export async function clockPlan(mode: Mode, researchId: string | null, short: boolean) {
  "use workflow";
  const first = await delayStep(timing.initial);

  if (mode === "prime") {
    return publishStep({ first });
  }

  await delayStep(timing.progress);
  await Promise.all([initialReads(), mode === "joined" ? checkTopic() : null]);
  const scope = await delayStep(timing.scope);
  const research = researchId ? await waitForTopic(researchId) : null;
  const opening = await delayStep(short ? 10 : timing.opening);

  if (short) {
    return publishStep({ first, opening, research, scope });
  }

  await delayStep(timing.course);
  await delayStep(timing.graph);
  await delayStep(timing.validate);
  await delayStep(timing.terms);
  const choices = await delayStep(100);

  const group =
    mode === "narrow"
      ? await decisions(12)
      : await Promise.all(Array.from({ length: 12 }, () => delayStep(timing.choice)));

  const saved = await delayStep(timing.save);
  await publishStep({ choices, first, group, opening, research, saved, scope });
}
