import { defineRule } from "@oxlint/plugins";
import { findDefinition } from "../utils/find-definition.js";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const UNIT_MS = new Map([
  ["ms", 1],
  ["s", SECOND],
  ["m", MINUTE],
  ["h", HOUR],
  ["d", DAY],
  ["w", 7 * DAY],
  ["y", 365 * DAY],
]);

const DURATION = /^(?<amount>\d+(?:\.\d+)?)\s*(?<unit>ms|[a-z])[a-z]*$/u;

/** `"10d" as const` and `"10d" satisfies Wait` read as `"10d"`. */
function unwrap(node) {
  return node?.type === "TSAsExpression" || node?.type === "TSSatisfiesExpression"
    ? unwrap(node.expression)
    : node;
}

/** A name its own scope binds to a value reads as that value. */
function resolve({ node: written, sourceCode }) {
  const node = unwrap(written);

  if (node?.type !== "Identifier") {
    return node;
  }

  const definition = findDefinition({ node, sourceCode });
  return definition?.type === "Variable" ? unwrap(definition.node.init) : null;
}

function readLiteral({ node, sourceCode }) {
  const value = resolve({ node, sourceCode });
  return value?.type === "Literal" ? value.value : null;
}

/** Null when the file doesn't say, as for a duration its caller passes. */
function readDuration({ node, sourceCode }) {
  const value = readLiteral({ node, sourceCode });

  if (typeof value !== "string") {
    return value;
  }

  const { amount, unit } = DURATION.exec(value)?.groups ?? {};
  return UNIT_MS.has(unit) ? Number(amount) * UNIT_MS.get(unit) : null;
}

/** `new Date(…)`, a field such as `input.deadlineAt`, or what a step returned. */
function isMoment({ node, sourceCode }) {
  const value = resolve({ node, sourceCode });
  return ["AwaitExpression", "MemberExpression", "NewExpression"].includes(value?.type);
}

function isCallTo(node, name) {
  return node?.type === "CallExpression" && node.callee.name === name;
}

function findProperty(node, name) {
  return node?.properties?.find((property) => property.key?.name === name)?.value;
}

/** The `sleep(…)` a callback makes itself, as its whole body or as a statement of it. */
function findSleep(callback) {
  const body = callback?.body;

  const calls =
    body?.type === "BlockStatement" ? body.body.map((statement) => statement.expression) : [body];

  return calls
    .map((call) => (call?.type === "AwaitExpression" ? call.argument : call))
    .find((call) => isCallTo(call, "sleep"));
}

/** What `repeatUntil` waits altogether: `run` runs `times` times, and `wait` between them. */
function readRepeatedWait({ node, sourceCode }) {
  const [options] = node.arguments;
  const times = readLiteral({ node: findProperty(options, "times"), sourceCode });

  const naps = [
    { count: times - 1, nap: findSleep(findProperty(options, "wait")) },
    { count: times, nap: findSleep(findProperty(options, "run")) },
  ];

  return naps.reduce(
    (total, { count, nap }) =>
      total + count * (nap ? readDuration({ node: nap.arguments[0], sourceCode }) : 0),
    0,
  );
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        const { sourceCode } = context;

        if (isCallTo(node, "sleep")) {
          const [until] = node.arguments;

          if (isMoment({ node: until, sourceCode })) {
            context.report({ messageId: "moment", node });
          } else if (readDuration({ node: until, sourceCode }) > DAY) {
            context.report({ messageId: "long", node });
          }
        }

        if (isCallTo(node, "repeatUntil") && readRepeatedWait({ node, sourceCode }) > DAY) {
          context.report({ messageId: "long", node });
        }
      },
    };
  },
  meta: {
    docs: { description: "A run ends before Vercel deletes the release it started on." },
    messages: {
      long: "Don't wait over a day in a run: it stays on the release that started it, and once Vercel deletes that release the run stops without finishing or failing. Let the run end and keep what's owed in the database, for the daily sweep (apps/api/src/workflows/sweeps) or another scheduled run to start once it's due.",
      moment:
        "A run that sleeps until a date can outlive its release: once Vercel deletes that release the run stops without finishing or failing. When the date can be over a day away, let the daily sweep start what's due instead (apps/api/src/workflows/sweeps). When it's always sooner, disable this line and say why.",
    },
    schema: [],
    type: "problem",
  },
});
