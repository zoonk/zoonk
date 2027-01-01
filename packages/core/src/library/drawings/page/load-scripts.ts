import "server-only";
import { readPageScripts } from "./page-scripts";

const SCRIPTS = [
  "css",
  "words",
  "placing",
  "svg-path",
  "flatten-html",
  "flatten-html-words",
  "flatten-svg",
  "flatten-svg-words",
  "flatten",
  "measure",
  "tight",
].map((name) => `library/drawings/page/scripts/${name}.ts`);

/** The page's own scripts, as one. */
export async function loadPageScripts(): Promise<string> {
  return `globalThis.drawingPage = (() => { "use strict"; {
${await readPageScripts(SCRIPTS)}
return { flattenPage, hintsOfPage, measurePage, middlesOf };
} })();`;
}
