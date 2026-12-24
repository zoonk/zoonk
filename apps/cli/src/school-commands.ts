import { type Command, type Options } from "./args.ts";
import { usageError } from "./errors.ts";
import { readJsonObject } from "./fix-arguments.ts";
import { planNote } from "./notes.ts";

export function findSchools(words: string[]): Command {
  const path =
    words.length > 0
      ? `/staff/schools?search=${encodeURIComponent(words.join(" "))}`
      : "/staff/schools";

  return { name: "request", request: { method: "GET", path } };
}

export function givePlan([file = ""]: string[]): Command {
  return {
    name: "request",
    note: planNote,
    request: {
      body: readJsonObject(file, "{ schoolId, terms, coveredIds?, orderNumber? }"),
      method: "POST",
      path: "/staff/school-plans",
    },
  };
}

export function loadCurricula(
  [source, release = null]: (string | null)[],
  options: Options,
): Command {
  return {
    name: "request",
    request: {
      body: { apply: options.apply === true, release, source },
      method: "POST",
      path: "/staff/curricula",
    },
  };
}

export function findSchoolContent([itemId = ""]: string[]): Command {
  return {
    name: "request",
    request: { method: "GET", path: `/staff/school-content?item=${encodeURIComponent(itemId)}` },
  };
}

export function writeSchoolContent(args: string[], { apply }: Options): Command {
  const [curriculum, grade, subject, from = null, ...rest] = args;

  if (!subject || rest.length > 0) {
    throw usageError(
      "Name a curriculum, a grade and a subject by their keys, and a code to start from if you like: pnpm zoonk staff write-school-content bncc-2018 6 math EF06MA07 [--apply]",
    );
  }

  return {
    name: "request",
    request: {
      body: { apply: apply === true, curriculum, from, grade, subject },
      method: "POST",
      path: "/staff/school-content",
    },
  };
}
