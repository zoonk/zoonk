import { readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { type Metafile, build } from "esbuild";

const SOURCE = /\.(?:tsx|ts|jsx|js|mdx|md)$/u;

/** Files esbuild needn't read: they hold no classes. */
const EMPTY = [
  ".css",
  ".gif",
  ".jpg",
  ".md",
  ".mdx",
  ".mp3",
  ".png",
  ".po",
  ".svg",
  ".ttf",
  ".txt",
  ".webp",
  ".woff2",
];

function escapeRegExp(text: string) {
  return text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}

/** Whether `file` writes `withFullStyles(() => import("<specifier>"))`: code a page loads for a later tap, never for its first paint. */
function loadsLater({
  file,
  specifier,
  texts,
}: {
  file: string;
  specifier: string;
  texts: Map<string, string>;
}) {
  const text = texts.get(file) ?? readFileSync(file, "utf8");
  texts.set(file, text);
  const quote = "[\"'`]";

  const later = new RegExp(
    String.raw`withFullStyles\(\s*\(\)\s*=>\s*import\(\s*${quote}${escapeRegExp(specifier)}${quote}\s*\)\s*\)`,
    "u",
  );

  return later.test(text);
}

/** Every module the app's entries import, with what each imports, from one esbuild pass over the workspace's own files. */
export async function importGraph({ appRoot, entries }: { appRoot: string; entries: string[] }) {
  const result = await build({
    absWorkingDir: appRoot,
    bundle: true,
    entryPoints: entries,
    format: "esm",
    jsx: "automatic",
    loader: Object.fromEntries(EMPTY.map((extension) => [extension, "empty" as const])),
    logLevel: "silent",
    metafile: true,
    outdir: "out",
    platform: "node",
    plugins: [
      {
        name: "workspace-only",
        setup(builder) {
          // oxlint-disable-next-line eslint/require-unicode-regexp -- esbuild's filters are Go regular expressions, which reject the flag.
          builder.onResolve({ filter: /^[^./]/ }, (args) =>
            args.path.startsWith("@zoonk/") || args.path.startsWith("@/")
              ? undefined
              : { external: true },
          );
        },
      },
    ],
    tsconfig: join(appRoot, "tsconfig.json"),
    write: false,
  });

  return result.metafile;
}

/**
 * The source files an entry can render on the server: its imports, `import()`s included, since
 * `next/dynamic`, `createOnDemand` and the player's activities render what they load. An `import()`
 * wrapped in `withFullStyles` only loads code for a later tap, which waits for every screen's sheet.
 */
export function reachableSources({
  appRoot,
  entry,
  metafile,
  roots,
  texts,
}: {
  appRoot: string;
  entry: string;
  metafile: Metafile;
  /** The folders the full sheet scans: a page's sheet scans only files in them, so it holds no class the full sheet lacks. */
  roots: string[];
  texts: Map<string, string>;
}): string[] {
  const seen = new Set([entry]);
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop() ?? "";
    const imports = metafile.inputs[file]?.imports ?? [];

    for (const record of imports) {
      const later =
        record.kind === "dynamic-import" &&
        record.original !== undefined &&
        loadsLater({ file: resolve(appRoot, file), specifier: record.original, texts });

      if (!record.external && !later && !seen.has(record.path)) {
        seen.add(record.path);
        queue.push(record.path);
      }
    }
  }

  return [...seen]
    .filter((file) => SOURCE.test(file) && !file.includes("node_modules"))
    .map((file) => resolve(appRoot, file))
    .filter((file) => roots.some((root) => file === root || file.startsWith(`${root}${sep}`)));
}
