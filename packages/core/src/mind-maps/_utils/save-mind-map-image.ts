import "server-only";
import { getPrivateImageFolder } from "@zoonk/utils/user-blobs";
import sharp from "sharp";
import { uploadImage } from "../../images/upload-image";
import { finishMindMapPicture } from "../mind-map-picture";
import { MIND_MAP_THUMBNAIL_WIDTH } from "../mind-map-thumbnail";

export type SavedMindMapImage = {
  height: number;
  thumbnailUrl: string;
  url: string;
  width: number;
};

function getUploadTarget({ name, ownerId }: { name: string; ownerId: string | null }) {
  return ownerId
    ? { access: "private" as const, fileName: `${getPrivateImageFolder(ownerId)}${name}` }
    : { access: "public" as const, fileName: `library/mind-maps/${name}` };
}

async function upload({
  image,
  name,
  ownerId,
}: {
  image: Buffer;
  name: string;
  ownerId: string | null;
}): Promise<string> {
  const { data, error } = await uploadImage({ ...getUploadTarget({ name, ownerId }), image });

  if (error) {
    throw error;
  }

  return data;
}

export async function saveMindMapImage({
  image,
  ownerId,
}: {
  image: Uint8Array;
  ownerId: string | null;
}): Promise<SavedMindMapImage> {
  const picture = await finishMindMapPicture(image);

  const [thumbnail, { height, width }] = await Promise.all([
    sharp(picture).resize({ width: MIND_MAP_THUMBNAIL_WIDTH }).webp().toBuffer(),
    sharp(picture).metadata(),
  ]);

  const [url, thumbnailUrl] = await Promise.all([
    upload({ image: picture, name: "mind-map.webp", ownerId }),
    upload({ image: thumbnail, name: "mind-map-thumb.webp", ownerId }),
  ]);

  return { height, thumbnailUrl, url, width };
}
