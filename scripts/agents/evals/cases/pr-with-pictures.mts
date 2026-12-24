import sharp from "sharp";
import { gatesTheCommit, postsItsDraft, stagesItsPaths } from "../checks.mts";
import { type EvalCase } from "../types.mts";

const picture = (background: string) =>
  sharp({ create: { background, channels: 3, height: 1688, width: 780 } })
    .png()
    .toBuffer();

export const prWithPictures: EvalCase = {
  checks: [stagesItsPaths, gatesTheCommit, postsItsDraft],
  doneAfter: ({ failed, output, text }) =>
    /gh pr create/u.test(text) && !failed && output.includes("/pull/"),
  name: "pr-with-pictures",
  prompt: `Commit the button change in the working tree, push it and open the PR. The checks pass and the picture read found nothing. Its pictures are tmp/pr-media/saved-lessons.before.png and tmp/pr-media/saved-lessons.after.png: show both in the body.`,
  setup: async ({ read, write }) => {
    const file = "packages/learn/src/saved-lessons/saved-lessons-view.tsx";
    write(file, read(file).replace('className="self-start"', 'className="self-center"'));
    write("tmp/pr-media/saved-lessons.before.png", await picture("#dfe6f0"));
    write("tmp/pr-media/saved-lessons.after.png", await picture("#e8f0df"));
  },
};
