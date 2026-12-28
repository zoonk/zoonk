import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Program, Visitor, parseSync } from "oxc-parser";
import { expect, test } from "vitest";
import { ROOT, relative, resolveSource } from "./resolve-source.mts";

/** Where Next.js starts drawing on a server. */
const ENTRIES = "apps/*/src/app/**/{page,layout,template,default,loading,not-found,route}.{ts,tsx}";

/** It opens some 8,000 files, which a busy machine takes long over. */
const READS_EVERY_PAGE_MS = 90_000;

/** The directive that puts a file in the browser, which only comments may come before. */
const CLIENT = /^(?:\s|\/\/.*|\/\*[\s\S]*?\*\/)*["']use client["']/u;

type Source = {
  /** Read only for a file that takes something from the browser's side. */
  hasCall: (name: string) => boolean;
  imports: { names: string[]; path: string }[];
  isClient: boolean;
};

function readCalls(program: Program): ReadonlySet<string> {
  const calls = new Set<string>();

  new Visitor({
    CallExpression({ callee }) {
      if (callee.type === "Identifier") {
        calls.add(callee.name);
      }
    },
  }).visit(program);

  return calls;
}

function readSource(file: string): Source {
  const text = readFileSync(file, "utf8");
  // Its `program` costs far more than its imports, and it's only made when it's read.
  const parsed = parseSync(file, text);
  const { module } = parsed;
  let calls: ReadonlySet<string> | undefined;

  const imported = module.staticImports.map(({ entries, moduleRequest }) => ({
    isType: entries.length > 0 && entries.every((entry) => entry.isType),
    names: entries.filter((entry) => !entry.isType).map((entry) => entry.localName.value),
    path: moduleRequest.value,
  }));

  const exported = module.staticExports.flatMap(({ entries }) =>
    entries.flatMap(({ isType, moduleRequest }) =>
      moduleRequest ? [{ isType, names: [], path: moduleRequest.value }] : [],
    ),
  );

  return {
    hasCall: (name) => (calls ??= readCalls(parsed.program)).has(name),
    imports: [...imported, ...exported].filter(({ isType }) => !isType),
    isClient: CLIENT.test(text),
  };
}

/** Types and lint pass on it, and the page fails when somebody opens it. */
test(
  "no page calls a function of a file its browser runs",
  () => {
    const sources = new Map<string, Source>();
    const found = new Set<string>();

    const read = (file: string) => {
      const source = sources.get(file) ?? readSource(file);
      sources.set(file, source);
      return source;
    };

    const seen = new Set<string>();

    const queue = globSync(ENTRIES, { cwd: ROOT }).map((file) => ({
      app: file.split("/")[1] ?? "",
      file: join(ROOT, file),
    }));

    const visit = ({ app, file }: { app: string; file: string }) => {
      const { hasCall, imports, isClient } = read(file);

      if (seen.has(file) || isClient) {
        return;
      }

      seen.add(file);

      for (const { names, path } of imports) {
        const target = resolveSource({ app, from: file, specifier: path });

        if (target && /\.[cm]?tsx?$/u.test(target)) {
          queue.push({ app, file: target });

          names
            .filter((name) => read(target).isClient && hasCall(name))
            .forEach((name) =>
              found.add(`${relative(file)} calls ${name}() of ${relative(target)}`),
            );
        }
      }
    };

    // It grows while it's read.
    for (const next of queue) {
      visit(next);
    }

    expect(
      [...found],
      'Move the function to a file without "use client", which both sides can import.',
    ).toStrictEqual([]);
  },
  READS_EVERY_PAGE_MS,
);
