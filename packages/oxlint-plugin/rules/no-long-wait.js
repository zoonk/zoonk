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

/** A name its own scope binds to a value reads as that value. */
function resolve({ node, sourceCode }) {
  if (node?.type !== "Identifier") {
    return node;
  }

  const definition = findDefinition({ node, sourceCode });
  return definition?.type === "Variable" ? definition.node.init : null;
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

/** What `repeatUntil({ times, wait: () => sleep(…) })` waits altogether. */
function readRepeatedWait({ node, sourceCode }) {
  const [options] = node.arguments;
  const nap = findProperty(options, "wait")?.body;

  if (!isCallTo(nap, "sleep")) {
    return null;
  }

  const duration = readDuration({ node: nap.arguments[0], sourceCode });
  const times = readLiteral({ node: findProperty(options, "times"), sourceCode });
  return duration === null || typeof times !== "number" ? null : duration * times;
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
      long: "Don't wait over a day in a run: it stays on the release that started it, and once Vercel deletes that release the run stops without finishing or failing. Keep what's owed on a row and let a run end: the daily sweep starts what's due (apps/api/src/workflows/sweeps), or the follow-up keeps its row until the work can start (ENDS_ITS_ROW in follow-ups-workflow.ts).",
      moment:
        "A run that sleeps until a date can outlive its release: once Vercel deletes that release the run stops without finishing or failing. When the date can be over a day away, let the daily sweep start what's due instead (apps/api/src/workflows/sweeps). When it's always sooner, disable this line and say why.",
    },
    schema: [],
    type: "problem",
  },
});
