/** Small handwriting stays readable. */
const LONGEST_EDGE = 2400;
const QUALITY = 0.85;

/** A phone's photo is often larger than one request can carry, so it's drawn again before it's sent. */
export async function shrinkPhoto(file: File): Promise<File> {
  const photo = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_EDGE / Math.max(photo.width, photo.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  canvas.getContext("2d")?.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();

  const drawn = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", QUALITY);
  });

  return drawn ? new File([drawn], file.name, { type: drawn.type }) : file;
}
