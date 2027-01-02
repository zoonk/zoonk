import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { ROOT, relative, resolveSource } from "./resolve-source.mts";

const TYPE_KEYS = new Set([
  "returnType",
  "superTypeArguments",
  "typeAnnotation",
  "typeArguments",
  "typeParameters",
]);

const TYPE_DECLARATIONS = new Set([
  "ImportDeclaration",
  "TSDeclareFunction",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
]);

/**
 * `fetch` called, passed around or read from `globalThis`. Types are erased, and an import of
 * `fetch` from a package is left to the import-path check.
 */
function mentionsFetch(node: unknown): boolean {
  if (typeof node !== "object" || node === null) {
    return false;
  }

  const type = "type" in node && typeof node.type === "string" ? node.type : "";

  if (TYPE_DECLARATIONS.has(type) || ("exportKind" in node && node.exportKind === "type")) {
    return false;
  }

  if (
    (type === "Identifier" && "name" in node && node.name === "fetch") ||
    (type === "Literal" && "value" in node && node.value === "fetch")
  ) {
    return true;
  }

  return Object.entries(node).some(([key, child]) => !TYPE_KEYS.has(key) && mentionsFetch(child));
}

function readImports(file: string) {
  const source = readFileSync(file, "utf8");
  const { module, program } = parseSync(file, source);

  const staticImports = [
    ...module.staticImports
      .filter(({ entries }) => entries.length === 0 || entries.some((entry) => !entry.isType))
      .map(({ moduleRequest }) => moduleRequest.value),
    ...module.staticExports.flatMap(({ entries }) =>
      entries.flatMap(({ isType, moduleRequest }) =>
        moduleRequest && !isType ? [moduleRequest.value] : [],
      ),
    ),
  ];

  const dynamicImports = module.dynamicImports.map(({ moduleRequest }) => {
    const request = source.slice(moduleRequest.start, moduleRequest.end);
    const path = /^["'](?<path>[^"']+)["']$/u.exec(request)?.groups?.path;

    if (!path) {
      throw new Error(`Can't follow import(${request}) in ${relative(file)}`);
    }

    return path;
  });

  return { dynamicImports, fetches: mentionsFetch(program), staticImports };
}

/** Every file of ours the proxy can load, every `import()` included, and every outside import path they use. */
function walk(app: string) {
  const files = new Map<string, { fetches: boolean }>();
  const outsideImports = new Set<string>();

  function visit(file: string) {
    if (files.has(file)) {
      return;
    }

    const { dynamicImports, fetches, staticImports } = readImports(file);
    files.set(file, { fetches });

    for (const specifier of [...staticImports, ...dynamicImports]) {
      const imported = resolveSource({ app, from: file, specifier });

      if (imported) {
        visit(imported);
      } else {
        outsideImports.add(specifier);
      }
    }
  }

  visit(join(ROOT, "apps", app, "src", "proxy.ts"));
  return { files, outsideImports: [...outsideImports] };
}

/** The only outside code each proxy may import: anything else could reach a service, so it's added here on purpose. */
const PROXY_OUTSIDE_IMPORTS = {
  api: ["next/server"],
  main: [
    "@formatjs/intl-localematcher",
    "@vercel/oidc",
    "better-auth/cookies",
    "negotiator",
    "next-intl/middleware",
    "next-intl/routing",
    "next/server",
    "server-only",
  ],
};

describe.each(Object.entries(PROXY_OUTSIDE_IMPORTS))(
  "%s's proxy, which every request in every region waits on",
  (app, allowed) => {
    it("never reaches the database or another service", () => {
      const { files, outsideImports } = walk(app);

      expect(
        [...files.keys()]
          .filter((file) => file.includes("/packages/db/"))
          .map((file) => relative(file)),
      ).toStrictEqual([]);

      expect(
        [...files].filter(([, { fetches }]) => fetches).map(([file]) => relative(file)),
      ).toStrictEqual([]);

      expect(outsideImports.filter((specifier) => !allowed.includes(specifier))).toStrictEqual([]);
    });
  },
);
