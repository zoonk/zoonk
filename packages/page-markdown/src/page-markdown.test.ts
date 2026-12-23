import { describe, expect, it } from "vitest";
import { getPageMarkdown, readPublicPage } from "./page-markdown";

const SITE = {
  groups: [],
  locales: ["en", "pt"],
  name: "Shop",
  starts: ["/start"],
  url: "https://shop.example",
  without: [],
};

function toMarkdown(main: string): string {
  const { content } = readPublicPage(`<html lang="en"><body><main>${main}</main></body></html>`);

  return content
    ? getPageMarkdown({ content, pageUrl: "https://shop.example/pt/pricing", site: SITE })
    : "";
}

describe("a prices page as Markdown", () => {
  it("says each price once, with what it's for, and answers the closed questions", () => {
    const markdown = toMarkdown(`
      <h1>Pay as <em>you go.</em></h1>
      <div data-slot="scene"><p>$999</p></div>
      <p><span class="sr-only">$49</span><span aria-hidden="true"><i>$</i><b>49</b></span><span>a month</span></p>
      <dl><div><dt>Each lesson</dt><dd>$0.10</dd><dd>Once per person</dd></div></dl>
      <a href="/pt/start">Start</a>
      <input type="range" aria-label="Lessons in a month" aria-valuetext="500 lessons" />
      <h2>Try it</h2>
      <form><label>Your site</label><button>Go</button></form>
      <h2>Questions</h2>
      <details><summary><span>Can I cancel?</span></summary><p>Yes. See <a href="/pt/terms#cancel">the terms</a>.</p></details>`);

    expect(markdown).toBe(`# Pay as you go.

$49 a month

- Each lesson: $0.10 (Once per person)

Lessons in a month: 500 lessons

## Questions

### Can I cancel?

Yes. See [the terms](https://shop.example/pt/terms#cancel).
`);
  });
});
