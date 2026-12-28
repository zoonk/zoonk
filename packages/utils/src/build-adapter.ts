import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
// oxlint-disable-next-line import/consistent-type-specifier-style -- Node.js runs this file as it is, and an inline type would load Next.js a second time.
import type { NextAdapter } from "next";

const platformPath = pathToFileURL(process.env.NEXT_ADAPTER_PATH ?? "").toString();
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Next.js loads the platform's adapter the same way.
const { default: platform } = (await import(platformPath)) as { default: NextAdapter };

const uploads: Promise<void>[] = [];

/**
 * React names the components above every part of a page that waits for the learner, each from an
 * error of its own. With ten lines a trace, that's a third of the work of writing Main's pages.
 * Only the processes that write pages start after this: the Vercel CLI can't run without its traces.
 */
function shortenPageWriterTraces(): void {
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --stack-trace-limit=1`.trim();
}

/**
 * The platform's adapter, for builds that write their pages sooner. Sentry's upload of the source
 * maps runs meanwhile, where Next.js would wait for it first, and is over before the platform
 * takes the files, since it also deletes the browser's source maps.
 */
const adapter: NextAdapter = {
  ...platform,
  async modifyConfig(config, context) {
    const modified = (await platform.modifyConfig?.(config, context)) ?? config;
    const afterCompile = modified.compiler?.runAfterProductionCompile;
    if (String(process.env.VERCEL_LAB).includes("reads")) process.env.TURBO_ENGINE_READ_CONCURRENCY = "64";

    return {
      ...modified,
      compiler: {
        ...modified.compiler,
        runAfterProductionCompile: async (build) => {
          shortenPageWriterTraces();
          const upload = afterCompile?.(build) ?? Promise.resolve();
          upload.catch(() => null);
          uploads.push(upload);
        },
      },
      // They'd give each trace fifty lines.
      enablePrerenderSourceMaps: false,
    };
  },
  async onBuildComplete({ outputs, ...build }) {
    await Promise.all(uploads);
    // Next.js listed the browser's source maps before the upload deleted them.
    const staticFiles = outputs.staticFiles.filter(({ filePath }) => existsSync(filePath));
    await platform.onBuildComplete?.({ ...build, outputs: { ...outputs, staticFiles } });
  },
};

/** @public */
export default adapter;
