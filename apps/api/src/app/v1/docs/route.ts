import { ApiReference } from "@scalar/nextjs-api-reference";

// oxlint-disable-next-line new-cap -- Scalar's ApiReference is a factory, not a class.
const renderReference = ApiReference({
  darkMode: true,
  theme: "default",
  url: "/v1/docs/openapi.json",
});

/** Scalar's page names no language (https://github.com/scalar/scalar/issues/11511), and this reference is written in English. */
export async function GET() {
  const page = renderReference();
  const html = await page.text();

  return new Response(html.replace("<html>", '<html lang="en">'), {
    headers: page.headers,
    status: page.status,
  });
}
