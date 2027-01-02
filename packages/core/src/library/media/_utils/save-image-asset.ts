import "server-only";
import { type ImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
// oxlint-disable-next-line zoonk/no-current-prompt-version -- Labels a new picture with the style that drew it; no lookup reads it.
import { IMAGE_STYLE_VERSION } from "@zoonk/ai/tasks/images/image-style";
import { type MediaAsset, db, foundRow, tables } from "@zoonk/db";
import { assertIdentityKeyScope } from "@zoonk/utils/identity-key";
import { getPrivateImageFolder } from "@zoonk/utils/user-blobs";
import sharp from "sharp";
import { optimizeImage } from "../../../images/optimize-image";
import { uploadImage } from "../../../images/upload-image";
import {
  type LibraryProvenance,
  createOrFindByIdentity,
  toProvenanceData,
} from "../../_utils/library-rows";
import { type PrivateTo, getPrivateReaderId, toPrivateColumns } from "../../private-to";

const IMAGE_MIME_TYPE = "image/webp";

const IMAGE_FILE_NAME = "step.webp";

type ImageAssetInput = PrivateTo & {
  alt: string | null;
  reuseKey: string;
  prompt: string;
  scene: ImageScene;
  palette: string;
  language: string | null;
  provenance: LibraryProvenance;
};

function getImageUpload(readerId: string | null) {
  return readerId
    ? {
        access: "private" as const,
        fileName: `${getPrivateImageFolder(readerId)}${IMAGE_FILE_NAME}`,
      }
    : { access: "public" as const, fileName: `library/images/${IMAGE_FILE_NAME}` };
}

/**
 * Image models may return the white background the style asks for as transparent pixels, which
 * show the screen behind them and read as black to a checker that ignores alpha. So every picture
 * is stored on white: the same picture on every platform and theme, and to its check.
 */
export async function uploadImageFile({
  image,
  readers,
}: {
  image: Uint8Array;
  readers: PrivateTo;
}) {
  const { data: optimized, error: optimizeError } = await optimizeImage({
    background: "white",
    image: Buffer.from(image),
  });

  if (optimizeError) {
    throw optimizeError;
  }

  const [{ height, width }, upload] = await Promise.all([
    sharp(optimized).metadata(),
    uploadImage({ ...getImageUpload(getPrivateReaderId(readers)), image: optimized }),
  ]);

  if (upload.error) {
    throw upload.error;
  }

  return { height, url: upload.data, width };
}

export type ImageAssetFile = Awaited<ReturnType<typeof uploadImageFile>>;

function saveAsset({
  checkOwedAt,
  input,
  loadFile,
}: {
  checkOwedAt: Date | null;
  input: ImageAssetInput;
  loadFile: () => Promise<ImageAssetFile>;
}): Promise<{ created: boolean; row: MediaAsset }> {
  assertIdentityKeyScope({ key: input.reuseKey, ownerId: getPrivateReaderId(input) });

  return createOrFindByIdentity({
    create: async () => {
      const file = await loadFile();

      return db
        .insert(tables.mediaAssets)
        .values({
          alt: input.alt,
          checkOwedAt,
          kind: "image",
          language: input.language,
          mimeType: IMAGE_MIME_TYPE,
          palette: input.palette,
          prompt: input.prompt,
          reuseKey: input.reuseKey,
          scene: input.scene,
          styleVersion: IMAGE_STYLE_VERSION,
          ...file,
          ...toPrivateColumns(input),
          ...toProvenanceData(input.provenance),
        })
        .returning()
        .then(foundRow);
    },
    findExisting: () =>
      db.query.mediaAssets
        .findFirst({ where: { reuseKey: input.reuseKey } })
        .then((row) => row ?? null),
  });
}

export function saveImageAsset({
  image,
  isChecked = false,
  ...input
}: ImageAssetInput & { image: Uint8Array; isChecked?: boolean }) {
  return saveAsset({
    checkOwedAt: isChecked ? null : new Date(),
    input,
    loadFile: () => uploadImageFile({ image, readers: input }),
  });
}

export function saveCheckedImageAsset({
  file,
  ...input
}: ImageAssetInput & { file: ImageAssetFile }) {
  return saveAsset({ checkOwedAt: null, input, loadFile: async () => file });
}
