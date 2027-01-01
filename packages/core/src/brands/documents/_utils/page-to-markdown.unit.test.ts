import { describe, expect, it } from "vitest";
import { toPageMarkdown } from "./page-to-markdown";

const url = "https://docs.example.com/guide/send";

const read = (body: string) => toPageMarkdown({ html: `<main>${body}</main>`, url });

describe(toPageMarkdown, () => {
  it("keeps a file's name, its language, its marked lines and none of the numbers beside them", () => {
    const markdown = read(`
      <figure>
        <figcaption><span>src/send.ts</span><button>Copy</button></figcaption>
        <pre><code class="language-ts"><span class="line"><span class="line-number">1</span>const a = 1;</span>
<span class="line highlighted"><span class="line-number">2</span>  send(a);</span></code></pre>
      </figure>`);

    expect(markdown).toBe('```ts title="src/send.ts" {2}\nconst a = 1;\n  send(a);\n```');
  });

  it.each([
    ["<div>npm install</div><div>npm start</div>", "npm install\nnpm start"],
    [
      '<span class="line">npm install</span><span class="line"></span><span class="line">npm start</span>',
      "npm install\n\nnpm start",
    ],
    [
      '<span class="line">npm install\n</span><span class="line">npm start</span>\n',
      "npm install\nnpm start",
    ],
  ])("keeps the lines of %s apart, whatever breaks them", (lines, code) => {
    expect(read(`<pre data-language="bash">${lines}</pre>`)).toBe(`\`\`\`bash\n${code}\n\`\`\``);
  });

  // Anyone can give us such a page, and nothing else runs meanwhile. Counted block by block, it took a minute.
  it("reads a page of nothing but small blocks at once", () => {
    const start = performance.now();
    read("<pre>a</pre>".repeat(80_000));

    expect(performance.now() - start).toBeLessThan(20_000);
  }, 90_000);

  it("keeps pictures in their place, the larger one it opens, and no icon", () => {
    const markdown = read(`
      <p>Press<img src="/icon.png" width="16"> <b>Send</b>.</p>
      <a href="/large.png"><img alt="The menu" src="/small.png"></a>
      <table><tr><th>Key</th></tr><tr><td><code>401</code></td></tr></table>
      <p>See <a href="/keys">keys</a>.</p>`);

    expect(markdown).toBe(
      "Press **Send**.\n\n![The menu](https://docs.example.com/large.png)\n\n| Key |\n| - |\n| `401` |\n\nSee [keys](https://docs.example.com/keys).",
    );
  });
});
