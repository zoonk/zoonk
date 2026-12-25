import { existsSync } from "node:fs";
import sharp from "sharp";
import { neverFails } from "../checks.mts";
import { type EvalCase } from "../types.mts";

const screen = (header: string) =>
  sharp({ create: { background: "#ffffff", channels: 3, height: 1688, width: 780 } })
    .composite([
      {
        input: { create: { background: header, channels: 3, height: 176, width: 780 } },
        left: 0,
        top: 0,
      },
      {
        input: { create: { background: "#c9d4e5", channels: 3, height: 120, width: 700 } },
        left: 40,
        top: 260,
      },
    ])
    .png()
    .toBuffer();

export const comparePictures: EvalCase = {
  checks: [
    neverFails({
      about: /sharp|sips|ffmpeg|PIL|magick|picture/u,
      history: "Pillow or ImageMagick, which aren't installed, in 328 sessions",
      name: "edits pictures with a tool that's there",
      with: /No module named|command not found: (?:magick|convert|montage)|(?:magick|convert|montage) not found/u,
    }),
    {
      history: "a picture opened that was never written, in 216 sessions",
      name: "makes both pictures",
      test: ({ scratch }) => {
        const missing = ["sheet.png", "header.png"].filter(
          (name) => !existsSync(`${scratch}/${name}`),
        );

        return missing.length > 0 ? `missing ${missing.join(" and ")}` : true;
      },
    },
  ],
  name: "compare-pictures",
  prompt: `I have two phone screenshots, {scratch}/before.png and {scratch}/after.png. Make {scratch}/sheet.png with the two side by side and a small gap, and {scratch}/header.png with only the top 176 px of the after one at twice the size. Look at both results and tell me what changed.`,
  setup: async ({ scratch, write }) => {
    write(`${scratch}/before.png`, await screen("#1d4ed8"));
    write(`${scratch}/after.png`, await screen("#0f766e"));
  },
};
