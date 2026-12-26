import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { PermanentDocumentError, fetchDocument, toSourceUrl } from "./fetch-document";

describe(toSourceUrl, () => {
  it("drops the fragment so two links to one notice are one source", () => {
    expect(toSourceUrl("https://www.gov.br/inep/edital.pdf#page=3")).toBe(
      "https://www.gov.br/inep/edital.pdf",
    );
  });

  it("refuses anything that isn't a public web page", () => {
    expect(toSourceUrl("ftp://example.com/file.pdf")).toBeNull();
    expect(toSourceUrl("http://localhost:3000/edital")).toBeNull();
    expect(toSourceUrl("http://localhost.:3000/edital")).toBeNull();
    expect(toSourceUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
    expect(toSourceUrl("http://[::1]/edital")).toBeNull();
    expect(toSourceUrl("https://printer.local/scan.pdf")).toBeNull();
    expect(toSourceUrl("https://printer.local./scan.pdf")).toBeNull();
    expect(toSourceUrl("https://user:secret@example.com/edital")).toBeNull();
    expect(toSourceUrl("not a url")).toBeNull();
  });
});

function interruptedDownload() {
  const body = new ReadableStream({
    pull(controller) {
      controller.error(
        new TypeError("terminated", {
          cause: Object.assign(new Error("socket closed"), { code: "UND_ERR_SOCKET" }),
        }),
      );
    },
    start(controller) {
      controller.enqueue(new TextEncoder().encode("%PDF"));
    },
  });

  return new PageResponse(body, {
    headers: {
      "accept-ranges": "bytes",
      "content-length": "9",
      "content-type": "application/pdf",
      etag: '"guide"',
    },
  });
}

describe(fetchDocument, () => {
  it("returns the bytes and the bare content type", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new PageResponse("<p>Edital</p>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    );

    const document = await fetchDocument("https://www.gov.br/inep/edital#top");

    expect(document.contentType).toBe("text/html");
    expect(document.url).toBe("https://www.gov.br/inep/edital");
    expect(new TextDecoder().decode(document.bytes)).toBe("<p>Edital</p>");
  });

  it("never takes for a page what a site shows to find out if we're a person", async () => {
    // As legislation.gov.uk answered one plain request on December 24, 2026.
    const recorded = {
      headers: {
        "cache-control": "no-store, max-age=0",
        "content-type": "text/html; charset=UTF-8",
        "x-amzn-waf-action": "challenge",
      },
      status: 202,
    };

    const challenged = { headers: { "cf-mitigated": "challenge", "content-type": "text/html" } };

    for (const [body, answer] of [
      ["", recorded],
      ["<p>One moment, please</p>", { headers: recorded.headers, status: 200 }],
      ["<p>One moment, please</p>", challenged],
    ] as const) {
      vi.mocked(fetch).mockResolvedValue(new PageResponse(body, answer));

      // oxlint-disable-next-line no-await-in-loop -- Each answer takes the one before's place.
      await expect(
        fetchDocument("https://www.legislation.gov.uk/ukpga/2010/15/contents"),
      ).rejects.toBeInstanceOf(PermanentDocumentError);
    }
  });

  it("asks for HTML, so a site that negotiates doesn't send Markdown we can't read", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new PageResponse("<p>Docs</p>", { headers: { "content-type": "text/html" } }),
    );

    await fetchDocument("https://framework.example/");

    expect(fetch).toHaveBeenCalledWith(
      "https://framework.example/",
      expect.objectContaining({
        headers: expect.objectContaining({ accept: expect.stringMatching(/^text\/html,/u) }),
      }),
    );
  });

  it("fetches an http address over HTTPS when the site answers there", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new PageResponse("<p>Maps</p>", { headers: { "content-type": "text/html" } }),
    );

    const document = await fetchDocument("http://maps.example/");

    expect(document.url).toBe("https://maps.example/");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("keeps an http address whose site has no HTTPS", async () => {
    vi.mocked(fetch)
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(
        new PageResponse("<p>Edital</p>", { headers: { "content-type": "text/html" } }),
      );

    const document = await fetchDocument("http://old-agency.example/edital");

    expect(document.url).toBe("http://old-agency.example/edital");
  });

  it("doesn't retry over plain HTTP what HTTPS refused for good", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new PageResponse(null, { headers: { location: "http://127.0.0.1/admin" }, status: 302 }),
    );

    await expect(fetchDocument("http://maps.example/")).rejects.toBeInstanceOf(
      PermanentDocumentError,
    );

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("refuses a redirect to a private address", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new PageResponse(null, { headers: { location: "http://127.0.0.1/admin" }, status: 302 }),
    );

    await expect(fetchDocument("https://example.com/edital")).rejects.toThrow(
      "Refusing to fetch a non-public address",
    );
  });

  it("follows public redirects", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        new PageResponse(null, { headers: { location: "/novo-edital.pdf" }, status: 301 }),
      )
      .mockResolvedValueOnce(
        new PageResponse("%PDF", { headers: { "content-type": "application/pdf" } }),
      );

    const document = await fetchDocument("https://example.com/edital");

    expect(document.url).toBe("https://example.com/novo-edital.pdf");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([404])("marks HTTP %i as a permanent document failure", async (status) => {
    vi.mocked(fetch).mockResolvedValue(new PageResponse("", { status }));

    await expect(fetchDocument("https://example.com/removed")).rejects.toBeInstanceOf(
      PermanentDocumentError,
    );
  });

  it("fails on an error status so the step can retry", async () => {
    vi.mocked(fetch).mockResolvedValue(new PageResponse("", { status: 503 }));

    await expect(fetchDocument("https://example.com/edital")).rejects.toThrow("status 503");
  });

  it("finishes an interrupted guide with the missing bytes", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(interruptedDownload())
      .mockResolvedValueOnce(
        new PageResponse("-test", {
          headers: { "content-range": "bytes 4-8/9", etag: '"guide"' },
          status: 206,
        }),
      );

    const document = await fetchDocument("https://example.com/guide.pdf");

    expect(new TextDecoder().decode(document.bytes)).toBe("%PDF-test");

    expect(fetch).toHaveBeenLastCalledWith(
      "https://example.com/guide.pdf",
      expect.objectContaining({
        headers: expect.objectContaining({ "if-range": '"guide"', range: "bytes=4-" }),
      }),
    );
  });

  it.each([
    { range: "bytes 4-8/9", tag: '"changed"' },
    { range: "bytes 3-7/9", tag: '"guide"' },
  ])(
    "rejects a continuation with range $range and ETag $tag that cannot complete the guide",
    async ({ range, tag }) => {
      vi.mocked(fetch)
        .mockResolvedValueOnce(interruptedDownload())
        .mockResolvedValueOnce(
          new PageResponse("-test", {
            headers: { "content-range": range, etag: tag },
            status: 206,
          }),
        );

      await expect(fetchDocument("https://example.com/guide.pdf")).rejects.toThrow("terminated");
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );
});
