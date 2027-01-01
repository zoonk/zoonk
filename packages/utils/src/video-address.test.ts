import { describe, expect, it } from "vitest";
import { readVideoAddress, toPlayerAddress } from "./video-address";

const MUX = "bYbfF365Ki02kuXt7xD1Jo6FZWp9Fm028dHbzDtK5PeOw";
const LOOM = "0281766fa2d04bb788eaf19e65135184";

describe(readVideoAddress, () => {
  it.each([
    ["https://www.youtube.com/watch?v=ZAZWk07AHKc&t=1m30s", "youtube", "ZAZWk07AHKc", 90],
    ["https://youtu.be/ZAZWk07AHKc?si=x", "youtube", "ZAZWk07AHKc", null],
    ["https://www.youtube-nocookie.com/embed/ZAZWk07AHKc?start=12", "youtube", "ZAZWk07AHKc", 12],
    ["https://i.ytimg.com/vi/ZAZWk07AHKc/hqdefault.jpg", "youtube", "ZAZWk07AHKc", null],
    ["https://vimeo.com/76979871#t=30s", "vimeo", "76979871", 30],
    ["https://player.vimeo.com/video/76979871?h=8272103f6e", "vimeo", "76979871", null],
    [`https://www.loom.com/share/${LOOM}?t=9`, "loom", LOOM, 9],
    ["https://acme.wistia.com/medias/e4a27b971d", "wistia", "e4a27b971d", null],
    ["https://fast.wistia.net/embed/iframe/e4a27b971d?time=8", "wistia", "e4a27b971d", 8],
    [`https://image.mux.com/${MUX}/thumbnail.jpg?time=0`, "mux", MUX, null],
    [`https://stream.mux.com/${MUX}.m3u8`, "mux", MUX, null],
  ])("reads %s", (address, host, id, start) => {
    expect(readVideoAddress(address)).toMatchObject({ host, id, start });
  });

  it.each([
    "https://www.youtube.com/@marlowick",
    "https://www.youtube.com/redirect?q=https://evil.example&v=ZAZWk07AHKc",
    "https://youtube.com.evil.example/embed/ZAZWk07AHKc",
    "https://notwistia.com/medias/e4a27b971d",
    "http://youtu.be/ZAZWk07AHKc",
    "https://marlowick.example/intro.mp4",
  ])("plays nothing from %s", (address) => {
    expect(readVideoAddress(address)).toBeNull();
  });
});

describe(toPlayerAddress, () => {
  it.each([
    ["https://youtu.be/ZAZWk07AHKc", "https://www.youtube-nocookie.com/embed/ZAZWk07AHKc"],
    [`https://image.mux.com/${MUX}/thumbnail.jpg`, `https://player.mux.com/${MUX}`],
    ["https://vimeo.com/76979871/8272103f6e", "https://player.vimeo.com/video/76979871"],
  ])("opens the player of %s", (address, player) => {
    const video = readVideoAddress(address);

    expect(video && toPlayerAddress(video).startsWith(player)).toBe(true);
  });

  it("opens a Vimeo video with its key alone, never what someone put in its place", () => {
    const video = readVideoAddress(`https://vimeo.com/76979871?h=${"é".repeat(1900)}`);

    expect(video && toPlayerAddress(video)).toBe(
      "https://player.vimeo.com/video/76979871?autoplay=1&dnt=1",
    );
  });

  it("keeps the moment and what opens it, whatever host it's on", () => {
    for (const address of [
      "https://youtu.be/ZAZWk07AHKc",
      "https://vimeo.com/76979871/8272103f6e",
      `https://www.loom.com/share/${LOOM}`,
      "https://acme.wistia.com/medias/e4a27b971d",
      `https://stream.mux.com/${MUX}.m3u8`,
    ]) {
      const video = { ...readVideoAddress(address)!, start: 24 };

      expect(readVideoAddress(toPlayerAddress(video))).toStrictEqual(video);
    }

    const part = { ...readVideoAddress(`https://stream.mux.com/${MUX}.m3u8`)!, end: 32, start: 24 };

    expect(readVideoAddress(toPlayerAddress(part))).toStrictEqual(part);
  });
});
