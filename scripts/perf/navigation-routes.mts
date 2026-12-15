import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, resolve, sep } from "node:path";

/** Keep literals as single tokens, so comments and strings cannot declare source contracts. */
function sourceTokens(source: string): string[] {
  return [
    ...source.matchAll(
      /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|[\w$]+|[^\s]/gu,
    ),
  ]
    .map(([token]) => token)
    .filter((token) => !token.startsWith("//") && !token.startsWith("/*"));
}

function requiresNavigation(source: string): boolean {
  const tokens = sourceTokens(source);

  return tokens.some((_token, index) => {
    const [exportToken, constToken, name, ...rest] = tokens.slice(index);

    if (exportToken !== "export" || constToken !== "const" || name !== "ensureStatic") {
      return false;
    }

    const assignment = rest.findIndex((part) => ["=", ";", "}"].includes(part));

    return (
      assignment !== -1 &&
      rest[assignment] === "=" &&
      ["'navigation'", '"navigation"'].includes(rest[assignment + 1] ?? "")
    );
  });
}

function urlPattern(directory: string): string {
  const segments = directory
    .split(sep)
    .filter((part) => part !== "." && !part.startsWith("(") && !part.startsWith("@"));

  return `/${segments.join("/")}`.replaceAll("%5F", "_");
}

export async function getNavigationRoutes(appDirectory: string): Promise<string[]> {
  const app = resolve(appDirectory);
  const files = globSync("**/{page,layout}.{ts,tsx,js,jsx,mdx}", { cwd: app });

  const sources = await Promise.all(
    files.map(async (file) => ({
      file,
      navigation: requiresNavigation(await readFile(resolve(app, file), "utf8")),
    })),
  );

  const layouts = sources
    .filter(({ file, navigation }) => navigation && basename(file).startsWith("layout."))
    .map(({ file }) => dirname(file));

  const pages = sources.filter(
    ({ file, navigation }) =>
      basename(file).startsWith("page.") &&
      (navigation ||
        layouts.some((layout) => layout === "." || file.startsWith(`${layout}${sep}`))),
  );

  return [...new Set(pages.map(({ file }) => urlPattern(dirname(file))))].toSorted();
}
