import { randomUUID } from "node:crypto";
import { Response, fetch } from "undici";
import { vi } from "vitest";

const PADDING = "Count the links on the old chain, then set the new one beside it before you cut. ";

export function helpPage({
  links = [],
  text,
  title,
}: {
  links?: string[];
  text: string;
  title: string;
}) {
  const anchors = links.map((href) => `<a href="${href}">Read on</a>`).join("");
  return `<html><body><nav>Shop Help</nav><main><h1>${title}</h1><p>${PADDING}${PADDING}</p><p>${text}</p>${anchors}</main></body></html>`;
}

export function toAddress(input: Parameters<typeof fetch>[0]): string {
  if (typeof input !== "string") {
    throw new TypeError("Pages are fetched by their address.");
  }

  return input;
}

type Answer = string | { location: string } | { status: number };

function toResponse(answer: Answer | undefined, url: string) {
  if (answer === undefined) {
    return new Response("Not found", { status: 404 });
  }

  if (typeof answer === "string") {
    const type = url.endsWith(".xml") || url.endsWith(".txt") ? "text/plain" : "text/html";
    return new Response(answer, { headers: { "content-type": `${type}; charset=utf-8` } });
  }

  return "location" in answer
    ? new Response(null, { headers: { location: answer.location }, status: 302 })
    : new Response("", { status: answer.status });
}

/** A site at an address of its own whose pages a test changes between readings. */
export function fakeSite() {
  const origin = `https://${randomUUID()}.halden.example`;
  const pages = new Map<string, Answer>();

  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = toAddress(input);
    return toResponse(pages.get(url.slice(origin.length)), url);
  });

  return {
    asked: () => vi.mocked(fetch).mock.calls.map(([input]) => toAddress(input)),
    origin,
    /** Publishes the pages and lists them in the site's map. */
    publish(entries: Record<string, Answer>) {
      for (const [path, answer] of Object.entries(entries)) {
        pages.set(path, answer);
      }

      const listed = [...pages.keys()].filter((path) => path.startsWith("/help"));

      pages.set(
        "/sitemap.xml",
        `<urlset>${listed.map((path) => `<url><loc>${origin}${path}</loc></url>`).join("")}</urlset>`,
      );
    },
    remove(path: string) {
      pages.delete(path);
    },
    serve(path: string, answer: Answer) {
      pages.set(path, answer);
    },
  };
}
