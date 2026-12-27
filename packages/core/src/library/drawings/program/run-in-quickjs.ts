import "server-only";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { type QuickJS } from "quickjs-wasi";

const MEMORY_BYTES = 201_326_592;

type QuickJsRun =
  | { status: "done"; value: string }
  | { message: string; stack: string; status: "failed" }
  | { status: "timeout" };

type EngineModule = { QuickJS: typeof QuickJS };

function importEngine(entry: string): Promise<EngineModule> {
  return import(/* turbopackIgnore: true */ pathToFileURL(entry).href);
}

/** Resolved through Node's own loader, because bundlers replace an imported `require.resolve`. */
async function loadQuickJs() {
  const { createRequire } = process.getBuiltinModule("node:module");
  const entry = createRequire(import.meta.url).resolve("quickjs-wasi");

  const [engine, bytes] = await Promise.all([
    importEngine(entry),
    readFile(join(dirname(dirname(entry)), "quickjs.wasm")),
  ]);

  return { ...engine, wasm: await WebAssembly.compile(bytes) };
}

let loaded: ReturnType<typeof loadQuickJs> | null = null;

/**
 * Runs scripts one after another in an engine with no file, network or page, then gives `call`'s
 * string. What the scripts do wrong is an answer; only a failure of ours throws.
 */
export async function runInQuickJs({
  call,
  limitMs,
  sources,
}: {
  call: string;
  limitMs: number;
  sources: readonly { code: string; name: string }[];
}): Promise<QuickJsRun> {
  loaded ??= loadQuickJs();
  const { QuickJS: Engine, wasm } = await loaded;
  const deadline = Date.now() + limitMs;

  const engine = await Engine.create({
    interruptHandler: () => Date.now() > deadline,
    memoryLimit: MEMORY_BYTES,
    wasm,
  });

  try {
    for (const { code, name } of sources) {
      engine.evalCode(code, name).dispose();
    }

    const result = engine.evalCode(call, "call.js");
    const value = result.toString();
    result.dispose();

    return { status: "done", value };
    // oxlint-disable-next-line zoonk/no-silent-catch -- What the scripts throw is their answer, returned with its message.
  } catch (error) {
    if (Date.now() > deadline) {
      return { status: "timeout" };
    }

    return {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? String(error.stack) : "",
      status: "failed",
    };
  } finally {
    engine.dispose();
  }
}
