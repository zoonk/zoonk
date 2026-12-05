import { describe, expect, it, vi } from "vitest";
import {
  type AudioBlobCache,
  getCachedAudioSourceUrl,
  storeAudioObjectUrl,
} from "./audio-blob-cache";

describe("audio blob cache", () => {
  it("falls back to the source URL when audio was not prefetched", () => {
    const cache: AudioBlobCache = new Map();

    expect(getCachedAudioSourceUrl({ cache, sourceUrl: "/audio/one.mp3" })).toBe("/audio/one.mp3");
  });

  it("evicts and revokes the least recently used object URL", () => {
    const cache: AudioBlobCache = new Map([
      ["/audio/one.mp3", "blob:one"],
      ["/audio/two.mp3", "blob:two"],
    ]);

    const revokeObjectUrl = vi.fn();

    storeAudioObjectUrl({
      cache,
      maxEntries: 2,
      objectUrl: "blob:three",
      revokeObjectUrl,
      sourceUrl: "/audio/three.mp3",
    });

    expect([...cache.entries()]).toStrictEqual([
      ["/audio/two.mp3", "blob:two"],
      ["/audio/three.mp3", "blob:three"],
    ]);

    expect(revokeObjectUrl).toHaveBeenCalledWith("blob:one");
  });
});
