/**
 * Shows a cut or a mix to a model that watches and listens, since an agent can't.
 *
 *   node film/watch.mts <file or YouTube link> <question> [model]
 */
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { gateway } from "./gateway.mts";

const TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
};

const [file, question, model = "google/gemini-4-neon"] = process.argv.slice(2);
const isLink = file?.startsWith("https://www.youtube.com/") ?? false;
const mediaType = isLink ? "video/mp4" : TYPES[extname(file ?? "")];

if (!file || !question || !mediaType) {
  throw new Error("Usage: node film/watch.mts <mp4, wav, mp3 or YouTube link> <question> [model]");
}

const data = isLink ? new URL(file) : await readFile(resolve(file));
const { generateText } = gateway();

const { text } = await generateText({
  messages: [
    {
      content: [
        { text: question, type: "text" },
        { data, mediaType, type: "file" },
      ],
      role: "user",
    },
  ],
  model,
});

process.stdout.write(`${text.trim()}\n`);
