/* oxlint-disable no-magic-numbers -- Sample IDs, learner data and loopback port. */
import { createServer } from "node:http";
import { json } from "node:stream/consumers";
import sharp from "sharp";
import { toAllowance } from "../../../../packages/core/src/entitlements/_utils/allowance-view.ts";
import { lessonStepCheckInputSchema } from "../../../../packages/core/src/lesson-player/contract.ts";
import { gradeStepAnswer } from "../../../../packages/core/src/lesson-player/grade-step-answer.ts";
import { marketSchema } from "./layout.mts";
import { goalId, id, lessonData, sample } from "./lessons.mts";
import { planData } from "./plan.mts";

const market = marketSchema.parse(process.argv[2]);
const data = sample(market);
const { t, lang, lessons } = data;
const { me, summary, next, onboarding, plan } = planData(data);

const earth = await sharp(`${import.meta.dirname}/../../studio/public/marketing/store/earth.svg`)
  .png()
  .toBuffer();

const slits = await sharp(`${import.meta.dirname}/../../studio/public/marketing/store/slits.svg`)
  .png()
  .toBuffer();

const date = new Date().toISOString();

const responses = new Map<string, unknown>([
  ["/sessions/email-code", { token: "local-preview" }],
  ["/me", me],
  ["/me/summary", { summary }],
  ["/me/onboarding-resume", { resume: null }],
  ["/onboarding/material", { revision: null, sources: [] }],
  [
    "/me/allowance",
    toAllowance({
      now: new Date(),
      tier: "free",
      totals: {
        activeGoals: 1,
        callSpend: [],
        kinds: new Map(),
        lessonStarts: { count: 0, latest: [], latestPrepared: [], prepared: 0 },
        spentTodayMicros: 0,
      },
    }),
  ],
  [`/checkpoints/${id(10)}/language-call`, { status: "notLanguage" }],
  [`/goals/${goalId}/onboarding`, onboarding],
  [`/goals/${goalId}/next`, next],
  [`/goals/${goalId}/plan`, plan],
]);

const routes: Record<string, string> = {
  duel: `/checkpoint/${id(10)}`,
  mock: `/mock/${id(11)}`,
  plan: `/start/${goalId}`,
};

await Promise.all(
  lessons.map(async (lesson) => {
    const { name, lessonId, step } = lesson;
    routes[name] = `/learn/${lessonId}`;
    responses.set(`/library/lessons/${lessonId}`, await lessonData(lesson, lang));

    responses.set(`/lessons/${lessonId}/questions`, {
      hasMore: false,
      id: id(201),
      lessonId,
      nextCursor: null,
      questions:
        name === "balance"
          ? [
              {
                answer: t.explain,
                context: { kind: "step", stepId: step.id, stepNumber: 1 },
                createdAt: date,
                figure: null,
                id: id(202),
                planChange: null,
                question: t.why,
                status: "completed",
                teachingChange: null,
                toolOffer: null,
                updatedAt: date,
              },
            ]
          : [],
    });
  }),
);

const practice = new Map([
  [`/checkpoints/${id(10)}`, "duel"],
  [`/mocks/${id(11)}`, "mock"],
]);

async function practiceView(path: string) {
  const fixture = practice.get(path);

  if (!fixture) {
    return null;
  }

  const response = await fetch(`http://127.0.0.1:5199/fixtures?scene=${fixture}`, {
    headers: { "X-NEXT-INTL-LOCALE": lang },
  }).catch(() => null);

  const value: unknown = response?.ok ? await response.json() : {};
  return { status: response?.status ?? 503, value };
}

createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://localhost").pathname.replace(/^\/v1\//u, "/");

  function send(value: unknown, status = 200) {
    res.writeHead(status, { "cache-control": "no-store", "content-type": "application/json" });
    res.end(JSON.stringify(value));
  }

  if (path === "/email-sign-in-codes") {
    res.writeHead(204);
    res.end();
    return;
  }

  const fixture = await practiceView(path);

  if (fixture) {
    send(fixture.value, fixture.status);
    return;
  }

  if (path === "/earth.png" || path === "/slits.png") {
    res.writeHead(200, { "content-type": "image/png" });
    res.end(path === "/earth.png" ? earth : slits);
    return;
  }

  if (responses.has(path)) {
    send(responses.get(path));
    return;
  }

  if (lessons.some((item) => path === `/library/lessons/${item.lessonId}/starts`)) {
    send(
      {
        answers: [],
        hyperdrive: { knownStepIds: [], streak: 0 },
        replay: false,
        runId: crypto.randomUUID(),
        saved: false,
        sessionId: null,
        startedAt: new Date().toISOString(),
      },
      201,
    );

    return;
  }

  const step = lessons.find((item) => path === `/steps/${item.step.id}/checks`)?.step;

  if (step && req.method === "POST") {
    const input = lessonStepCheckInputSchema.safeParse(await json(req).catch(() => null));

    const grade =
      input.success && gradeStepAnswer({ answer: input.data.answer, language: lang, step });

    if (!grade) {
      send({}, 400);
      return;
    }

    send({
      checked: true,
      corrections: [],
      keyPoints: null,
      savedMistake: false,
      score: null,
      spelling: null,
      ...grade,
      answerText: undefined,
    });

    return;
  }

  send({ error: { code: "NOT_FOUND", message: "No preview fixture" } }, 404);
}).listen(47_638, "127.0.0.1", () => process.stdout.write(`${JSON.stringify(routes, null, 2)}\n`));
