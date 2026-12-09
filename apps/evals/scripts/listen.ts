import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { readEvalAudio } from "@/lib/audio-files";
import { getAllOutputsForTask } from "@/lib/output-loader";
import { type Listening, buildListenPage } from "@/lib/read-page/listen-page";
import { pullSavedResults, taskResults } from "@/lib/saved-results";
import { getBaseTestCaseId } from "@/lib/test-case-runs";
import { TEST_CASES } from "@/tasks/language-audio/test-cases";
import { zoonkDefaultProvider } from "@zoonk/ai/gateway";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { isSpeechModelName } from "@zoonk/ai/tasks/audio/speech-models";
import { sourcesStamp } from "../../../scripts/pr/provenance.mts";

const REPOSITORY = path.resolve(import.meta.dirname, "../../..");

const usage = `Usage: pnpm --filter evals eval:listen [options]

Writes a page of audio clips to open in a T3 Code thread, each text read by several voices.

  --case <id>        Saved language-audio clips for this case (repeatable); free
  --model <id>       Only these models (repeatable); with --text, the models to generate with
  --text <text>      Generate this text now instead (paid, a fraction of a cent per clip)
  --language <code>  The text's language, with --text
  --out <dir>        Where to write (default: a new folder in the system temp folder)
`;

const { values: options } = parseArgs({
  options: {
    case: { multiple: true, type: "string" },
    help: { type: "boolean" },
    language: { type: "string" },
    model: { multiple: true, type: "string" },
    out: { type: "string" },
    text: { type: "string" },
  },
});

function print(line = "") {
  process.stdout.write(`${line}\n`);
}

async function savedListening(caseId: string): Promise<Listening> {
  const testCase = TEST_CASES.find((entry) => entry.id === caseId);

  if (!testCase) {
    throw new Error(`No language-audio case ${caseId}.`);
  }

  await pullSavedResults(taskResults("language-audio"));
  const outputs = await getAllOutputsForTask("language-audio");

  const clips = await Promise.all(
    [...outputs]
      .filter(([modelId]) => !options.model || options.model.includes(modelId))
      .flatMap(([modelId, saved]) => {
        const found = saved.outputs.find((entry) => getBaseTestCaseId(entry.testCaseId) === caseId);

        const audioPath = found
          ? (JSON.parse(found.output) as { audioPath?: string }).audioPath
          : undefined;

        return audioPath ? [{ audioPath, modelId }] : [];
      })
      .map(async ({ audioPath, modelId }) => ({
        audio: await readEvalAudio(audioPath),
        source: modelId,
      })),
  );

  return { clips, language: testCase.userInput.language, text: testCase.userInput.text };
}

async function freshListening(text: string): Promise<Listening> {
  const language = options.language;
  const requested = options.model ?? [];
  const models = requested.filter((model) => isSpeechModelName(model));

  if (!language || models.length === 0 || models.length !== requested.length) {
    throw new Error("With --text, pass --language and one --model per speech model to compare.");
  }

  globalThis.AI_SDK_DEFAULT_PROVIDER = zoonkDefaultProvider;

  const clips = await Promise.all(
    models.map(async (model) => {
      const { data, error } = await generateLanguageAudio({ language, model, text });

      if (error) {
        throw error;
      }

      print(`${model}: $${(data.provenance.costUsd ?? 0).toFixed(6)}`);
      return { audio: data.audio, source: model };
    }),
  );

  return { clips, language, text };
}

async function main() {
  // Before the audio wait, so a source edited meanwhile can't stamp a page drawn by older code.
  const build = await sourcesStamp({ app: "evals", repository: REPOSITORY });

  const listenings = options.text
    ? [await freshListening(options.text)]
    : await Promise.all((options.case ?? []).map((caseId) => savedListening(caseId)));

  if (listenings.every((listening) => listening.clips.length === 0)) {
    throw new Error("No clips found. Pass --case with a saved language-audio case, or --text.");
  }

  const page = buildListenPage({ build, listenings });

  const out = path.resolve(
    options.out ?? path.join(os.tmpdir(), `listen-${randomBytes(4).toString("hex")}`),
  );

  const png = path.join(out, "listen.png");

  await fs.mkdir(out, { recursive: true });

  await Promise.all([
    fs.writeFile(png, page.png),
    fs.writeFile(path.join(out, "listen.html"), page.shell(png)),
    fs.writeFile(path.join(out, "listen-portable.html"), page.portable),
  ]);

  print(`Wrote ${out}/listen.html: show it by passing its HTML to T3 Code's html_render.`);
}

if (options.help || (!options.case && !options.text)) {
  process.stdout.write(usage);
} else {
  await main();
}
