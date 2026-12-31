import { type BrowserContext, type Route } from "@playwright/test";
import { UPLOAD_ORIGIN, readBlob, writeBlob } from "./blob-store";

const UPLOAD_HEADERS = {
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "PUT",
  "access-control-allow-origin": "*",
};

const NOT_FOUND = 404;
/** Vercel Blob lets any page read a public file. */
const SHARED = { "access-control-allow-origin": "*" };

const drop = (route: Route) => route.abort();

/** Nothing a page sends gets there, until what this answers is called. */
export async function dropUploads(context: BrowserContext): Promise<() => Promise<void>> {
  await context.route(`${UPLOAD_ORIGIN}/**`, drop);
  return () => context.unroute(`${UPLOAD_ORIGIN}/**`, drop);
}

/** Lets a page send files to the app's stand-in for Vercel Blob and see the pictures it keeps. */
export async function openBlobs(context: BrowserContext): Promise<void> {
  await context.route(`${UPLOAD_ORIGIN}/**`, async (route) => {
    const request = route.request();
    const body = request.postDataBuffer();

    if (request.method() === "PUT" && body) {
      await writeBlob({
        body,
        contentType: request.headers()["content-type"] ?? "",
        pathname: new URL(request.url()).pathname.slice(1),
      });
    }

    await route.fulfill({ body: "{}", headers: UPLOAD_HEADERS });
  });

  await context.route("**/_next/image?**", async (route) => {
    const picture = new URL(route.request().url()).searchParams.get("url") ?? "";
    const found = URL.canParse(picture) ? await readBlob(picture) : null;

    await (found
      ? route.fulfill({ body: found.body, contentType: found.contentType })
      : route.fallback());
  });

  await context.route(/\.public\.blob\.vercel-storage\.com\//u, async (route) => {
    const found = await readBlob(route.request().url());

    await (found
      ? route.fulfill({ body: found.body, contentType: found.contentType, headers: SHARED })
      : route.fulfill({ status: NOT_FOUND }));
  });
}
