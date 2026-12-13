import { describe, expect, it } from "vitest";
import { mediaResponse } from "./media-response";

const BODY = new Uint8Array([10, 11, 12, 13, 14]);

function serve(range: string | null, body = BODY) {
  return mediaResponse({
    contentType: "audio/mp4",
    headers: { "cache-control": "private, no-store" },
    range,
    stream: new Response(body).body!,
  });
}

async function read(serving: Promise<Response>) {
  const response = await serving;

  return {
    bytes: [...new Uint8Array(await response.arrayBuffer())],
    contentLength: response.headers.get("content-length"),
    contentRange: response.headers.get("content-range"),
    status: response.status,
  };
}

describe(mediaResponse, () => {
  it("streams the whole file when no range is asked", async () => {
    const response = await serve(null);

    await expect(read(Promise.resolve(response))).resolves.toStrictEqual({
      bytes: [10, 11, 12, 13, 14],
      contentLength: null,
      contentRange: null,
      status: 200,
    });

    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-type")).toBe("audio/mp4");
  });

  it("answers Safari's opening probe with the two bytes it asked for", async () => {
    await expect(read(serve("bytes=0-1"))).resolves.toStrictEqual({
      bytes: [10, 11],
      contentLength: "2",
      contentRange: "bytes 0-1/5",
      status: 206,
    });
  });

  it("sends the rest of the file for an open range and clamps an end past it", async () => {
    await expect(read(serve("bytes=3-"))).resolves.toMatchObject({
      bytes: [13, 14],
      contentRange: "bytes 3-4/5",
    });

    await expect(read(serve("bytes=2-99"))).resolves.toMatchObject({
      bytes: [12, 13, 14],
      contentRange: "bytes 2-4/5",
    });
  });

  it("sends the last bytes for a suffix range", async () => {
    await expect(read(serve("bytes=-2"))).resolves.toMatchObject({
      bytes: [13, 14],
      contentRange: "bytes 3-4/5",
      status: 206,
    });
  });

  it("refuses a range that starts past the end", async () => {
    await expect(read(serve("bytes=5-"))).resolves.toStrictEqual({
      bytes: [],
      contentLength: null,
      contentRange: "bytes */5",
      status: 416,
    });
  });

  it("sends the whole file with its length for a range it doesn't read", async () => {
    await expect(read(serve("bytes=0-1,3-4"))).resolves.toStrictEqual({
      bytes: [10, 11, 12, 13, 14],
      contentLength: "5",
      contentRange: null,
      status: 200,
    });
  });

  it("sends an empty file whole whatever range is asked", async () => {
    await expect(read(serve("bytes=-2", new Uint8Array()))).resolves.toStrictEqual({
      bytes: [],
      contentLength: "0",
      contentRange: null,
      status: 200,
    });
  });
});
