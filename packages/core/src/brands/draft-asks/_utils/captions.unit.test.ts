import { describe, expect, it } from "vitest";
import { readCaptions, toWholeSentences } from "./captions";

const FIRST = `WEBVTT
X-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:900000

1
00:00:16.000 --> 00:00:20.000
<v Ana>Over here we find the keys.

2
00:00:20.000 --> 00:00:28.000
Now press New key, and it shows
one you can copy.
`;

const SECOND = `WEBVTT

2
00:00:20.000 --> 00:00:28.000
Now press New key, and it shows
one you can copy.

3
00:00:28.000 --> 00:00:31.000
Then go back to the app.
`;

const said = readCaptions(`${FIRST}\n${SECOND}`);

describe(readCaptions, () => {
  it("says each thing once, a few seconds at a time", () => {
    expect(said).toStrictEqual([
      { end: 20, start: 16, words: "Over here we find the keys." },
      { end: 24, start: 20, words: "Now press New key, and it" },
      { end: 28, start: 24, words: "shows one you can copy." },
      { end: 31, start: 28, words: "Then go back to the app." },
    ]);
  });

  it("looks at no more than half an hour of a file made to be costly", () => {
    const endless = "00:00.000 --> 99999999:00:00.000\nOn and on.";

    const many = Array.from(
      { length: 2000 },
      (_, index) => `00:${String(index % 60).padStart(2, "0")}.${index} --> 00:59.999\nAgain.`,
    );

    expect(readCaptions(`WEBVTT\n\n${endless}`)).toStrictEqual([]);
    expect(readCaptions(many.join("\n\n")).length).toBeLessThanOrEqual(450);
  });

  it("reads nothing from a page that isn't captions", () => {
    expect(readCaptions("<!doctype html><p>Not found</p>")).toStrictEqual([]);
  });
});

describe(toWholeSentences, () => {
  it("plays the sentence a moment starts in and the one it ends in", () => {
    expect(toWholeSentences({ end: 28, start: 24 }, said)).toStrictEqual({ end: 28, start: 20 });
    expect(toWholeSentences({ end: 24, start: 20 }, said)).toStrictEqual({ end: 28, start: 20 });
    expect(toWholeSentences({ end: 20, start: 16 }, said)).toStrictEqual({ end: 20, start: 16 });
  });
});
