import "server-only";
import { get } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { findFontFile } from "./company-fonts";
import { FONT_TYPES } from "./look-contract";

/** One file of a company's typeface, as it was sent. Null for another company's, or one that isn't there. */
export async function readFont(
  file: Parameters<typeof findFontFile>[0],
): Promise<{ contentType: string; stream: ReadableStream<Uint8Array> } | null> {
  const found = await findFontFile(file);

  const blob =
    found && (await get(found.pathname, { access: "private", ...getPrivateBlobStore() }));

  return found && blob?.stream
    ? { contentType: FONT_TYPES[found.format], stream: blob.stream }
    : null;
}
