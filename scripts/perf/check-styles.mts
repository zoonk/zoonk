import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { builtDocumentProblems } from "./styles-built.mts";
import { budgetProblems, sourceProblems } from "./styles.mts";

const { values } = parseArgs({ options: { built: { type: "string" }, dist: { type: "string" } } });

const root = resolve(import.meta.dirname, "../..");

const cli = join(
  dirname(fileURLToPath(import.meta.resolve("@tailwindcss/cli/package.json"))),
  "dist/index.mjs",
);

function checkSources() {
  const problems = [];
  const theme = readFileSync(join(root, "packages/ui/src/styles/globals.css"), "utf8");

  if (theme.includes("@source") || !theme.includes('@import "tailwindcss" source(none)')) {
    problems.push(
      "The shared theme must use source(none). Each app declares its own Tailwind sources.",
    );
  }

  const apps = new Set<string>();

  for (const where of globSync(["apps/*/src/**/*.css", "packages/*/src/**/*.css"], { cwd: root })) {
    const sheet = join(root, where);
    const text = readFileSync(sheet, "utf8").replaceAll(/\/\*[\s\S]*?\*\//gu, "");
    const [folder, app] = where.split(sep);
    const entry = text.includes("@zoonk/ui/styles/globals.css");
    problems.push(...sourceProblems({ entry, text, where }));

    if (entry && folder === "apps" && app) {
      apps.add(app);

      const css = execFileSync(process.execPath, [cli, "-i", sheet, "--minify"], {
        cwd: dirname(sheet),
      });

      const bytes = gzipSync(css).length;
      process.stdout.write(`${where} — ${bytes} bytes gzipped\n`);
      problems.push(...budgetProblems({ app, css: bytes, fonts: [], where }));
    }
  }

  for (const config of globSync("apps/*/next.config.*", { cwd: root })) {
    const app = config.split(sep)[1];

    if (app && !apps.has(app)) {
      problems.push(`${app} needs an app stylesheet importing @zoonk/ui/styles/globals.css.`);
    }
  }

  return problems;
}

const problems = values.built
  ? builtDocumentProblems({
      app: values.built,
      dist: values.dist ?? join(root, "apps", values.built, ".next"),
    })
  : checkSources();

if (problems.length > 0) {
  process.stderr.write(`${problems.slice(0, 10).join("\n")}\n`);
  process.exitCode = 1;
}
