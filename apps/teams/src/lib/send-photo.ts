import { type StoredProofFile } from "@zoonk/core/teams/proof/proof-files";
import { safeAsync } from "@zoonk/utils/error";

/** Long enough to read the small print of a certificate, and a tenth of what a phone's camera makes. */
const LONGEST_SIDE = 2200;
const QUALITY = 0.85;

/** A phone's photo is bigger than one request can carry, so it's made smaller here. A PDF goes as it is. */
async function toSmaller(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    return file;
  }

  const { data: picture, error } = await safeAsync(() => createImageBitmap(file));

  // A photo this browser can't draw, such as an iPhone's own kind on a computer. The server says if it can't either.
  if (error) {
    return file;
  }

  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();

  const smaller = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", QUALITY);
  });

  return smaller ?? file;
}

/** Sends a photo or a PDF ahead of the press that records it. */
export async function sendPhoto({
  company,
  file,
  whose,
}: {
  company: string;
  file: File;
  whose: "company" | "person";
}): Promise<StoredProofFile | null> {
  const smaller = await toSmaller(file);
  const form = new FormData();
  form.set("company", company);
  form.set("file", new File([smaller], "photo", { type: smaller.type }));
  form.set("whose", whose);

  const { data, error } = await safeAsync(async () => {
    const response = await fetch("/api/proof-files", { body: form, method: "POST" });
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Our own route answers with it.
    return response.ok ? ((await response.json()) as StoredProofFile) : null;
  });

  return error ? null : data;
}
