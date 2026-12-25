import { toPrivateFileResponse } from "@zoonk/core/files/private-file-response";
import { readOwnFile } from "@zoonk/core/files/read-own-file";

const STATUS = { notFound: 404, unauthorized: 401 } as const;

/**
 * On the app's own origin because an image request sends its session cookie but no bearer token. It only
 * reads, so it needs no same-origin check.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ folder: string; name: string; ownerId: string }> },
) {
  const { folder, name, ownerId } = await context.params;

  const file = await readOwnFile({
    ifNoneMatch: request.headers.get("if-none-match"),
    pathname: `${folder}/${ownerId}/${name}`,
  });

  if (file.status === "unauthorized" || file.status === "notFound") {
    return new Response(null, { status: STATUS[file.status] });
  }

  return toPrivateFileResponse({ file, range: request.headers.get("range") });
}
