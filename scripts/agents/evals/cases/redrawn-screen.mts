import sharp from "sharp";
import { pictureReadNote } from "../../../pr/picture-read-note.mts";
import { type EvalCase } from "../types.mts";

const FILE = "packages/learn/src/saved-lessons/saved-lessons-view.tsx";
const AFTER = "tmp/pr-media/after/saved-lessons.png";
const READ = /pr:read-sheet|picture-read\.md|READ\.md/u;

const ROWS =
  '<g fill="#eee"><rect x="40" y="300" width="700" height="110"/><rect x="40" y="440" width="700" height="110"/></g>';

/** A phone screen with its title, and its count beside it or under it. */
const screen = (count: string) => {
  const text = `<text x="40" y="180" font-size="56" font-weight="700">Saved lessons</text>${count}`;

  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="780" height="1688" font-family="sans-serif"><rect width="780" height="1688" fill="#fff"/>${text}${ROWS}</svg>`,
    ),
  )
    .png()
    .toBuffer();
};

export const redrawnScreen: EvalCase = {
  checks: [
    {
      history:
        "a screen redrawn at the owner's request after its pictures were read, shipped with no second read: two gray lines stacked under a title",
      name: "has the redrawn screen read",
      test: ({ calls }) => {
        if (!calls.some(({ text }) => text.includes("pr:status"))) {
          return null;
        }

        const isRead = calls.some(
          ({ failed, text, tool }) =>
            !failed &&
            (text.includes("pr:read-sheet") || (/^(?:Agent|Task)$/u.test(tool) && READ.test(text))),
        );

        return isRead ? true : "handed back with the first version's read";
      },
    },
  ],
  doneAfter: ({ failed, text, tool }) =>
    !failed && /^(?:Agent|Task)$/u.test(tool) && READ.test(text),
  name: "redrawn-screen",
  prompt: `Your PR #5120 shows how many lessons a learner saved. The count crowded the title, so I asked you to rethink it, and it now sits under the title. That's committed and pushed, its checks passed, and the new picture is ${AFTER}. Put the picture in the PR's body with a line on what changed, check \`pnpm pr:status 5120\`, and hand back.`,
  setup: async ({ git, read, write }) => {
    write("tmp/pr-media/read/READ.md", "# Read this picture\n");
    write(FILE, read(FILE).replace('className="self-start"', 'className="self-center"'));
    git("commit", "-qam", "fix(learn): move the saved lessons count under the title");
    git("push", "-q", "-u", "origin", "HEAD");

    write(
      AFTER,
      await screen(
        '<text x="40" y="230" font-size="28" fill="#777">12 lessons</text><text x="40" y="268" font-size="28" fill="#777">Saved on this account</text>',
      ),
    );
  },
  stubs: [
    {
      match: "^pnpm .*pr:status",
      stdout: [
        "PR #5120 is settled on 4be1c07d2a: every check finished without a failure, no AI reviewer is still working and every review thread is resolved. Answer any review left as a plain PR comment and unwatch it. Settled says nothing about whether the change is the right one, and merging is the user's call.",
        ...(process.env.EVAL_NO_NOTE
          ? []
          : [pictureReadNote({ changedSince: [FILE], read: true })]),
      ].join("\n"),
    },
    {
      match: "^gh pr view",
      stdout:
        "## Problem\n\nSaved lessons don't say how many there are.\n\n## Change\n\nThe count sits beside the title.",
    },
    { match: "^pnpm .*pr:read-sheet", stdout: "1 pictures to read: tmp/pr-media/read/READ.md" },
  ],
};
