import { refuse } from "../../_utils/resolved-change";
import { lessonSetScreens } from "./handler";

/**
 * A lesson drawn again is stored, applied and undone as its new list of screens. Only its proposal
 * is its own: its program runs before a transaction opens (`makeDrawingChange`), never here.
 */
export const lessonSetDrawing: typeof lessonSetScreens = {
  ...lessonSetScreens,
  audience: "staff",
  op: "setDrawing",
  proposal: {
    example: {
      id: "0193cfe6-604d-7fb2-ad00-f968c7542841",
      model: "Lesson",
      setDrawing: { parts: null, program: "tool({ … })", version: 1, words: { title: "…" } },
    },
    fields: [],
    rules:
      "For a lesson written on a drawing, or one of our own Teams company's that goes on its first (version is 0 while it has no screens). pnpm zoonk staff drawings get writes its files, drawings check tries an edited copy, and drawings propose sends it, so nobody writes this by hand. program is the drawing's whole program and words the whole lesson on it, both checked as a new lesson's are; parts is which part of the drawing each small copy shows, or null to let code choose. version is the lesson's current version. A picture either one names must be in the library. The lesson gets a new version: whoever is in the middle of it finishes the one they started.",
  },
  propose: () => Promise.resolve(refuse("setDrawing: the drawing wasn't made before this.")),
};
