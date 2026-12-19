// Generates stills and short silent clips through Vercel AI Gateway, for the human shots a film can't capture from the app.
// Run from a Vercel-linked app folder (OIDC):
//   cd <repo>/apps/api && node <studio>/scripts/gen-video.mjs <spec.json> <outdir> [id,id…]
// spec.json: [{ "id", "kind": "image"|"video", "model", "prompt", "aspectRatio"?, "size"?, "duration"?, "resolution"?, "firstFrame"?: "<png path>", "references"?: ["<png>"], "seed"? }]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { experimental_generateVideo, generateImage } from "ai";

const [specPath, outDir, only] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(specPath, "utf8"));
mkdirSync(outDir, { recursive: true });

async function run(clip) {
  const ext = clip.kind === "image" ? "png" : "mp4";
  const out = path.join(outDir, `${clip.id}.${ext}`);
  if (existsSync(out) && !only) return console.log("skip", clip.id);
  const t = Date.now();
  if (clip.kind === "image") {
    const res = await generateImage({
      model: clip.model,
      prompt: clip.references
        ? { text: clip.prompt, images: clip.references.map((file) => readFileSync(file)) }
        : clip.prompt,
      ...(clip.aspectRatio ? { aspectRatio: clip.aspectRatio } : {}),
      ...(clip.size ? { size: clip.size } : {}),
      ...(clip.seed ? { seed: clip.seed } : {}),
    });
    writeFileSync(out, res.image.uint8Array);
  } else {
    const res = await experimental_generateVideo({
      model: clip.model,
      prompt: clip.prompt,
      aspectRatio: clip.aspectRatio ?? "16:9",
      duration: clip.duration ?? 5,
      generateAudio: false,
      ...(clip.resolution ? { resolution: clip.resolution } : {}),
      ...(clip.seed ? { seed: clip.seed } : {}),
      ...(clip.firstFrame
        ? { frameImages: [{ frameType: "first_frame", image: readFileSync(clip.firstFrame) }] }
        : {}),
      ...(clip.references
        ? { inputReferences: clip.references.map((file) => readFileSync(file)) }
        : {}),
      maxRetries: 0,
    });
    writeFileSync(out, res.video.uint8Array);
  }
  console.log("ok", clip.id, ((Date.now() - t) / 1000).toFixed(0) + "s");
}

const picked = spec.filter((clip) => !only || only.split(",").includes(clip.id));
const results = await Promise.allSettled(picked.map(run));
results.forEach(
  (r, i) =>
    r.status === "rejected" && console.log("FAIL", picked[i].id, r.reason?.message ?? r.reason),
);
