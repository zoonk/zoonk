import { isJsonObject } from "@zoonk/utils/json";
import {
  getOptionPictureRequests,
  getPictureKey,
  getStepImageRequest,
  withPictureRequest,
} from "../../../../library/media/_utils/step-image-request";
import { type ContentFixMediaNeed } from "../../media-schema";
import { type Screen, type ScreenList, type ScreenMediaLink } from "./schema";
import { type ScreenLesson } from "./snapshot";

export type PendingMedia = { links: ScreenMediaLink[]; media: ContentFixMediaNeed[] };

export function setPictureRequest({
  entry,
  path,
  problems,
  screen,
}: {
  entry: ScreenList["screens"][number];
  path: string;
  problems: string[];
  screen: Screen;
}) {
  if (!entry.picture) {
    return;
  }

  if (entry.mediaAssetId !== undefined) {
    problems.push(`${path}.picture: request a new picture or link an existing mediaAssetId.`);
  }

  const { content, diagram } = withPictureRequest({
    content: screen.content,
    kind: screen.kind,
    picture: entry.picture,
  });

  if (diagram && entry.picture.parts) {
    problems.push(
      `${path}.picture.parts: a labeled diagram numbers the parts in its fields.parts; change them in content.`,
    );
  }

  screen.content = content;
  screen.mediaAssetId = null;
  screen.pictureAvailableAt = null;
  screen.pictureRedraws = 0;
  screen.pictureRemovedAt = null;
}

export function validatePicture({
  screen,
  original,
  picture,
  path,
  problems,
}: {
  screen: Screen;
  original?: Screen;
  picture: boolean;
  path: string;
  problems: string[];
}) {
  const request = getPictureKey(screen);

  if (
    request &&
    !picture &&
    !screen.mediaAssetId &&
    (!original || request !== getPictureKey(original))
  ) {
    problems.push(
      `${path}.mediaAssetId: request a new picture or link an existing checked picture.`,
    );
  }

  if (screen.mediaAssetId && !request && screen.mediaAssetId !== original?.mediaAssetId) {
    problems.push(`${path}.content: add the picture request describing what the screen shows.`);
  }

  const previousOptions = original ? getOptionPictureRequests(original) : [];

  for (const option of getOptionPictureRequests(screen)) {
    if (
      !previousOptions.some(
        (old) =>
          old.optionId === option.optionId &&
          old.prompt === option.prompt &&
          old.alt === option.alt,
      )
    ) {
      problems.push(
        `${path}.content.options: option ${option.optionId} needs a checked picture. Keep its current picture or supply a text option.`,
      );
    }
  }

  const image = screen.content.image;

  if (
    isJsonObject(image) &&
    typeof image.url === "string" &&
    image.url !== (isJsonObject(original?.content.image) ? original.content.image.url : null)
  ) {
    problems.push(
      `${path}.content.image.url: use an existing checked mediaAssetId for a new picture.`,
    );
  }
}

/**
 * One drawing per picture request, linked to every screen that asks for it, as a lesson draws a
 * picture it shows on several screens once. A redraw reaches every screen showing that picture,
 * or the lesson would show two drawings of it.
 */
export function preparePictures({
  lesson,
  list,
  problems,
  screens,
}: {
  lesson: ScreenLesson;
  list: ScreenList;
  problems: string[];
  screens: Screen[];
}): PendingMedia {
  const asked = screens.flatMap((screen) => {
    if (!list.screens[screen.position]?.picture) {
      return [];
    }

    const request = getStepImageRequest(screen);
    const pictureKey = getPictureKey(screen);

    if (!request || !pictureKey) {
      problems.push(
        `screens[${String(screen.position)}].picture: use a screen kind that supports a picture.`,
      );

      return [];
    }

    return [{ pictureKey, position: screen.position, request }];
  });

  const drawings = [...Map.groupBy(asked, ({ pictureKey }) => pictureKey).values()].flatMap(
    ([first, ...others]) =>
      first ? [{ ...first, key: `picture:${String(first.position)}`, others }] : [],
  );

  for (const screen of screens) {
    const drawing = drawings.find(({ pictureKey }) => pictureKey === getPictureKey(screen));

    if (drawing && !list.screens[screen.position]?.picture) {
      problems.push(
        `screens[${String(screen.position)}].picture: this screen shows the picture screens[${String(drawing.position)}] draws anew. Give it the same picture so both show the new drawing.`,
      );
    }
  }

  return {
    links: drawings.flatMap(({ key, others, position }) =>
      [position, ...others.map((other) => other.position)].map((shown) => ({
        key,
        position: shown,
        target: "picture" as const,
      })),
    ),
    media: drawings.map(({ key, request }) => ({
      alt: request.alt,
      context: request.screenText,
      key,
      kind: "picture" as const,
      language: lesson.language,
      numberedParts: request.parts ? [...request.parts] : undefined,
      request: request.prompt,
      withoutText: lesson.targetLanguage === null ? undefined : true,
    })),
  };
}
