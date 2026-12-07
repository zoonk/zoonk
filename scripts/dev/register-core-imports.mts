import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { extname } from "node:path";

const NEXT_MODULES = new Set(["next/cache", "next/headers", "next/navigation", "next/server"]);

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith(".md")) {
      return nextLoad(url, context);
    }

    const source = readFileSync(new URL(url), "utf8");

    return {
      format: "module",
      shortCircuit: true,
      source: `export default ${JSON.stringify(source)};`,
    };
  },
  resolve(specifier, context, nextResolve) {
    if (NEXT_MODULES.has(specifier)) {
      return nextResolve(`${specifier}.js`, context);
    }

    try {
      const resolved = nextResolve(specifier, context);

      if (
        resolved.url.endsWith(".json") &&
        /\.m?ts$/u.test(context.parentURL ?? "") &&
        // A CommonJS `require.resolve` passes no attributes.
        !context.importAttributes?.type
      ) {
        return { ...resolved, importAttributes: { ...context.importAttributes, type: "json" } };
      }

      return resolved;
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ERR_MODULE_NOT_FOUND" &&
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        !extname(specifier) &&
        context.parentURL &&
        /\.m?ts$/u.test(context.parentURL)
      ) {
        return nextResolve(`${specifier}.ts`, context);
      }

      throw error;
    }
  },
});
