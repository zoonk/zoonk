import "server-only";
import { createHash } from "node:crypto";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type ImageScene, describeImageScene } from "@zoonk/ai/tasks/images/image-scene-schema";
import { getImagePalette } from "@zoonk/ai/tasks/images/image-style";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { readStoredFile } from "../../files/read-stored-file";
import { drawImage, reviewImage } from "../../library/media/_utils/draw-image";
import { planLibraryImageScene } from "../../library/media/_utils/plan-library-image";
import {
  saveCheckedImageAsset,
  uploadImageFile,
} from "../../library/media/_utils/save-image-asset";
import { getPrivateReaderId } from "../../library/private-to";
import { type ContentFixMediaNeed } from "../media-schema";
import { findFixReaders } from "./team-only-batches";

type PictureNeed = Extract<ContentFixMediaNeed, { kind: "picture" }>;

/** `findings` is what the check found wrong in the picture drawn before for this need. */
export function planFixPicture({
  findings,
  need,
}: {
  findings: readonly string[];
  need: PictureNeed;
}): Promise<ImageScene> {
  return planLibraryImageScene({
    alt: need.alt,
    findings,
    language: need.language,
    numberedParts: need.numberedParts,
    request: need.request,
    screenText: need.context,
    textAllowed: !need.withoutText,
  });
}

export async function drawFixPicture({
  findings,
  fixId,
  need,
  scene,
}: {
  findings: readonly string[];
  fixId: string;
  need: PictureNeed;
  scene: ImageScene;
}) {
  const palette = getImagePalette(need.category);

  const drawn = await drawImage({
    alt: need.alt,
    canvas: "landscape",
    corrections: findings,
    language: need.language,
    palette,
    scene,
  });

  if ("flaw" in drawn) {
    throw new Error(`The proposed picture can't be used: ${drawn.flaw}`);
  }

  return {
    file: await uploadImageFile({ image: drawn.image, readers: await findFixReaders(fixId) }),
    palette: palette.key,
    provenance: drawn.provenance,
  };
}

export async function checkFixPicture({
  drawn,
  need,
  scene,
}: {
  drawn: Awaited<ReturnType<typeof drawFixPicture>>;
  need: PictureNeed;
  scene: ImageScene;
}) {
  return reviewImage({
    alt: need.alt ?? need.request,
    image: await readStoredFile({ url: drawn.file.url }),
    language: need.language,
    scene,
    serviceTier: chooseServiceTier({ wait: "later" }),
  });
}

export async function storeFixPicture({
  drawn,
  fixId,
  need,
  scene,
}: {
  drawn: Awaited<ReturnType<typeof drawFixPicture>>;
  fixId: string;
  need: PictureNeed;
  scene: ImageScene;
}) {
  const key = createHash("sha256").update(need.key).digest("hex");
  const readers = await findFixReaders(fixId);
  const hasWords = !need.numberedParts?.length && scene.labels.length > 0;

  const { row } = await saveCheckedImageAsset({
    ...drawn,
    alt: need.alt ?? need.request,
    language: hasWords ? need.language : null,
    ...readers,
    prompt: describeImageScene(scene),
    reuseKey: scopeIdentityKey({
      key: `image:fix:${fixId}:${key}`,
      ownerId: getPrivateReaderId(readers),
    }),
    scene,
  });

  return { key: need.key, kind: "picture" as const, mediaAssetId: row.id, url: row.url };
}
