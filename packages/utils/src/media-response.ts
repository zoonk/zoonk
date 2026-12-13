const PARTIAL_CONTENT = 206;
const RANGE_NOT_SATISFIABLE = 416;

type ByteRange = { end: number; start: number } | "unsatisfiable" | null;

/** One `bytes=` range, as media players ask for it; null serves the whole file, as RFC 9110 allows. */
function readByteRange({ range, size }: { range: string; size: number }): ByteRange {
  const { first, last } = /^bytes=(?<first>\d*)-(?<last>\d*)$/u.exec(range.trim())?.groups ?? {
    first: "",
    last: "",
  };

  if (size === 0 || (!first && !last)) {
    return null;
  }

  if (!first) {
    const suffix = Number(last);
    return suffix === 0 ? "unsatisfiable" : { end: size - 1, start: Math.max(size - suffix, 0) };
  }

  const start = Number(first);
  const end = last ? Math.min(Number(last), size - 1) : size - 1;

  return start >= size || end < start ? "unsatisfiable" : { end, start };
}

/**
 * A stored file, answering a `Range` with only that part. Safari opens an `<audio>` source with
 * `Range: bytes=0-1` and won't play an MP4 streamed whole, since Next.js drops a streamed
 * response's `Content-Length`. Only a range request reads the file before answering; the rest
 * stream.
 */
export async function mediaResponse({
  contentType,
  headers,
  range,
  stream,
}: {
  contentType: string;
  headers: Record<string, string>;
  range: string | null;
  stream: ReadableStream<Uint8Array>;
}): Promise<Response> {
  const common = { ...headers, "accept-ranges": "bytes", "content-type": contentType };

  if (!range) {
    return new Response(stream, { headers: common });
  }

  const body = await new Response(stream).bytes();
  const size = body.byteLength;
  const byteRange = readByteRange({ range, size });

  if (byteRange === "unsatisfiable") {
    return new Response(null, {
      headers: { ...common, "content-range": `bytes */${size}` },
      status: RANGE_NOT_SATISFIABLE,
    });
  }

  if (!byteRange) {
    return new Response(body, { headers: { ...common, "content-length": String(size) } });
  }

  const { end, start } = byteRange;

  return new Response(body.slice(start, end + 1), {
    headers: {
      ...common,
      "content-length": String(end - start + 1),
      "content-range": `bytes ${start}-${end}/${size}`,
    },
    status: PARTIAL_CONTENT,
  });
}
