/**
 * Stands in for the API's `POST /internal/brand-pages`, for the tests and for working on the box
 * alone. A website's name says how it answers: `down.example` fails, `refused.example` is refused,
 * and any other gets a page here.
 */
import { createServer } from "node:http";
import { BRAND_PAGES_SECRET_HEADER } from "@zoonk/utils/shared-secret";
import { FAKE_API_PORT, FAKE_API_URL } from "./fake-api-url.ts";

const UNAUTHORIZED = 401;
const BAD_REQUEST = 400;
const SERVER_ERROR = 500;

async function readJson(request: AsyncIterable<Uint8Array>): Promise<unknown> {
  const chunks: Uint8Array[] = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function getWebsite(body: unknown): URL | null {
  return typeof body === "object" &&
    body !== null &&
    "website" in body &&
    typeof body.website === "string"
    ? URL.parse(body.website)
    : null;
}

const server = createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/internal/brand-pages") {
    response.setHeader("Content-Type", "text/html").end(`<h1>Page made</h1><p>${request.url}</p>`);
    return;
  }

  if (request.headers[BRAND_PAGES_SECRET_HEADER] !== process.env.BRAND_PAGES_SECRET) {
    response.writeHead(UNAUTHORIZED).end();
    return;
  }

  const website = getWebsite(await readJson(request));

  if (!website || website.hostname === "refused.example") {
    response.writeHead(BAD_REQUEST).end();
    return;
  }

  if (website.hostname === "down.example") {
    response.writeHead(SERVER_ERROR).end();
    return;
  }

  response
    .setHeader("Content-Type", "application/json")
    .end(JSON.stringify({ url: `${FAKE_API_URL}/made/${website.hostname}` }));
});

server.listen(FAKE_API_PORT);
