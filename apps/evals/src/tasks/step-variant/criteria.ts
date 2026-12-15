import { type Criterion } from "@/lib/types";

export const STEP_VARIANT_CRITERIA: Criterion[] = [
  {
    expectations: `Check whether the version is what was asked. "field": the same idea with its example set in the field named in KEY, the way people there meet it at work. "tool": the same idea shown the way the learner does it in the tool named in KEY, with real function names, syntax, menus and output that work in every choice the key lists ("Google Sheets or Excel"); when the original is a check, ask what the tool does or shows. Distinguish stored values from displayed output and verify any claim about printing against the actual code. "tool" with KEY "no-install": every step that would install, open or run something on the learner's own device becomes an example they read (what would be typed and exactly what it shows or prints) or a small simulation to follow, never asking them to install, download, open or run anything, and never saying they miss out. A field version whose example isn't from that field, a tool version with wrong syntax or output, or a no-install version that still asks the learner to do something on their device fails the learner who asked for it; a version where the field or tool barely shows is a smaller cost.`,
    id: "versionFit",
    label: "Actually the version asked for",
  },
  {
    expectations: `Check faithfulness and accuracy. The same idea as the original screen, every fact and number correct, nothing that contradicts the original, and no ideas that belong to other lessons. Any error teaches the learner something wrong; drifting to a different idea is a smaller cost.`,
    id: "faithful",
    label: "Faithful and correct",
  },
  {
    expectations: `Check the writing. One short screen (about the original's length, never a wall of text), short sentences, "you", the requested language variant, no introduction such as "Here is a version for nurses", no filler and no promises of results. An introduction, filler or a much longer screen costs the learner reading time; the wrong language is text they can't read.`,
    id: "writing",
    label: "Short, plain writing",
  },
];
