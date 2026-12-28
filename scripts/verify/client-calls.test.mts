import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Visitor, parseSync } from "oxc-parser";
import { expect, test } from "vitest";
import { ROOT, relative, resolveSource } from "./resolve-source.mts";

/** Where Next.js starts drawing on a server. */
const ENTRIES = "apps/*/src/app/**/{page,layout,template,default,loading,not-found,route}.{ts,tsx}";

type Source = {
  calls: ReadonlySet<string>;
  imports: { names: string[]; path: string }[];
  isClient: boolean;
};

function readSource(file: string): Source {
  const { module, program } = parseSync(file, readFileSync(file, "utf8"));
  const calls = new Set<string>();

  new Visitor({
    CallExpression({ callee }) {
      if (callee.type === "Identifier") {
        calls.add(callee.name);
      }
    },
  }).visit(program);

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
    calls,
    imports: [...imported, ...exported].filter(({ isType }) => !isType),
    isClient: program.body.some((item) => "directive" in item && item.directive === "use client"),
  };
}

/** Types and lint pass on it, and the page fails when somebody opens it. */
test("no page calls a function of a file its browser runs", () => {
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
    const { calls, imports, isClient } = read(file);

    if (seen.has(`${app}:${file}`) || isClient) {
      return;
    }

    seen.add(`${app}:${file}`);

    for (const { names, path } of imports) {
      const target = resolveSource({ app, from: file, specifier: path });

      if (target && /\.[cm]?tsx?$/u.test(target)) {
        queue.push({ app, file: target });

        names
          .filter((name) => calls.has(name) && read(target).isClient)
          .forEach((name) => found.add(`${relative(file)} calls ${name}() of ${relative(target)}`));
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
});
