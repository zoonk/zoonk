import { put } from "@vercel/blob";
import { type SafeReturn, safeAsync } from "@zoonk/utils/error";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";

export async function uploadAudio({
  fileName,
  audio,
  access = "public",
  addRandomSuffix = true,
}: {
  fileName: string;
  audio: Uint8Array;
  access?: "private" | "public";
  addRandomSuffix?: boolean;
}): Promise<SafeReturn<string>> {
  const buffer = Buffer.from(audio);

  const { data: blob, error } = await safeAsync(() =>
    put(fileName, buffer, {
      access,
      addRandomSuffix,
      ...(access === "private" ? getPrivateBlobStore() : {}),
    }),
  );

  if (error) {
    return { data: null, error };
  }

  return { data: blob.url, error: null };
}
