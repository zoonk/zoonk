import { describe, expect, it } from "vitest";
import { findPageVideo } from "./find-page-video";

const MUX = "ez00US9Rp4HQtfh4hU1JmFdbQeCP02yZ2wbg7G00IEJ8JQ";

const inPage = (body: string) =>
  `<html><body><nav><iframe src="https://www.youtube.com/embed/AAAAAAAAAAA"></iframe></nav><main>${body}</main></body></html>`;

const find = (body: string, text = "") => findPageVideo({ html: inPage(body), text });

describe(findPageVideo, () => {
  it.each([
    ['<iframe src="//www.youtube.com/embed/ZAZWk07AHKc?rel=0"></iframe>', "ZAZWk07AHKc"],
    ['<lite-youtube videoid="ZAZWk07AHKc"></lite-youtube>', "ZAZWk07AHKc"],
    [`<mux-player playback-id="${MUX}"></mux-player>`, MUX],
    [`<img src="https://image.mux.com/${MUX}/thumbnail.jpg?time=0">`, MUX],
    [`<p>Hi</p><script>self.push("\\u003cVideoPlayer id=\\"${MUX}\\" /\\u003e")</script>`, MUX],
  ])("finds what a page plays in %s", (body, id) => {
    expect(find(body)).toContain(id);
  });

  it("reads it from the page's own file, as docs kept with the code have it", () => {
    expect(find("", '# Send one\n\n<YouTube id="ZAZWk07AHKc" title="How" />')).toContain(
      "ZAZWk07AHKc",
    );
  });

  it("plays none of the examples in a page about videos", () => {
    const example = `<VideoPlayer id="${MUX}" />`;
    const script = `<script>self.push("${example.replaceAll('"', String.raw`\"`)}")</script>`;

    expect(find(script, `Place one:\n\n\`\`\`tsx\n${example}\n\`\`\``)).toBeNull();
    expect(find("", `Write \`${example}\` where it goes.`)).toBeNull();
  });

  it("takes nothing from a menu, a link, or a picture that isn't a video's", () => {
    expect(
      find(
        '<a href="https://www.youtube.com/watch?v=ZAZWk07AHKc">A talk</a><img src="/hero.png"><Card id="invoices">',
      ),
    ).toBeNull();
  });
});
