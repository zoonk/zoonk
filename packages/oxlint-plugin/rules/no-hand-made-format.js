import { defineRule } from "@oxlint/plugins";

const DATE_METHODS = new Set([
  "dateTime",
  "dateTimeRange",
  "relativeTime",
  "toLocaleDateString",
  "toLocaleTimeString",
]);

const DATE_OPTIONS = new Set([
  "dateStyle",
  "day",
  "hour",
  "minute",
  "month",
  "timeStyle",
  "weekday",
  "year",
]);

const INTL_FORMATTERS = new Set(["DateTimeFormat", "DurationFormat", "RelativeTimeFormat"]);

const DURATION = /(?<![\w.#/-])\d+(?:[.,]\d+)?[ \u00A0]?(?:h|hr|hrs|min|mins)(?![\w-]|\.\d)/u;

/** The unit right after a value the code puts in: `${minutes} min`. */
const UNIT_AFTER_VALUE = /^[ \u00A0]?(?:h|hr|hrs|min|mins)(?![\w-]|\.\d)/u;

function isTest(context) {
  return /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(context.filename);
}

function hasDateOptions(call) {
  return call.arguments.some(
    (argument) =>
      argument.type === "ObjectExpression" &&
      argument.properties.some((property) => DATE_OPTIONS.has(property.key?.name)),
  );
}

/** `Intl.DateTimeFormat`, with `new` or called as a function. */
function isIntlFormatter(callee) {
  return (
    callee.type === "MemberExpression" &&
    callee.object.name === "Intl" &&
    INTL_FORMATTERS.has(callee.property.name)
  );
}

function isDateCall(node) {
  const { callee } = node;

  if (callee.type !== "MemberExpression" || callee.computed) {
    return false;
  }

  const method = callee.property.name;

  return (
    isIntlFormatter(callee) ||
    DATE_METHODS.has(method) ||
    (method === "toLocaleString" && hasDateOptions(node))
  );
}

/** A template's text that follows one of its values, not the text it opens with. */
function followsValue(node) {
  return node.parent.quasis?.indexOf(node) > 0;
}

/** A translator's note quotes an example ("such as “15 min”"); nobody reads it on a screen. */
function isTranslatorNote(node) {
  const { parent } = node;
  return parent?.type === "Property" && parent.key?.name === "description";
}

export default defineRule({
  createOnce(context) {
    function checkText(node, text) {
      if (typeof text === "string" && DURATION.test(text) && !isTest(context)) {
        context.report({ messageId: "duration", node });
      }
    }

    return {
      CallExpression(node) {
        if (isDateCall(node) && !isTest(context)) {
          context.report({ messageId: "date", node: node.callee.property });
        }
      },
      JSXText(node) {
        checkText(node, node.value);
      },
      Literal(node) {
        if (!isTranslatorNote(node)) {
          checkText(node, node.value);
        }
      },
      NewExpression(node) {
        const { callee } = node;

        if (isIntlFormatter(callee) && !isTest(context)) {
          context.report({ messageId: "date", node: callee });
        }
      },
      TemplateElement(node) {
        if (isTranslatorNote(node.parent) || isTest(context)) {
          return;
        }

        if (followsValue(node) && UNIT_AFTER_VALUE.test(node.value.cooked ?? "")) {
          context.report({ messageId: "duration", node });
          return;
        }

        checkText(node, node.value.cooked);
      },
    };
  },

  meta: {
    docs: { description: "A screen's dates, times and durations come from the shared formatters." },
    messages: {
      date: "Format a date or a time with the shared formatters, by the role it has on the screen (`useFormatIsoDate` and `useFormatMomentDate` from `@zoonk/learn/_utils/iso-date`, `formatIsoDate` from `@zoonk/utils/date-format`), so every screen writes it one way.",
      duration:
        "Build a duration with `formatDuration` (`@zoonk/utils/duration`) instead of writing its number and unit by hand.",
    },
    schema: [],
    type: "problem",
  },
});
