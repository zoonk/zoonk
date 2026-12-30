import { isJsonObject } from "@zoonk/utils/json";
import {
  getOptionPictureRequests,
  getPictureKey,
  getStepImageRequest,
} from "../../../library/media/_utils/step-image-request";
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
  const ways = [entry.attachment, entry.mediaAssetId, entry.picture];

  if (ways.filter((way) => way !== undefined).length > 1) {
    problems.push(
      `${path}: a screen shows one picture. Send only one of attachment, mediaAssetId and picture.`,
    );
  }

  if (!entry.picture) {
    return;
  }

  screen.content = { ...screen.content, image: entry.picture };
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

  const attachedOptions = new Set(
    screen.optionPictures
      .filter(
        (row) =>
          !original?.optionPictures.some(
            (old) => old.optionId === row.optionId && old.mediaAssetId === row.mediaAssetId,
          ),
      )
      .map(({ optionId }) => optionId),
  );

  for (const option of getOptionPictureRequests(screen)) {
    if (
      !attachedOptions.has(option.optionId) &&
      !previousOptions.some(
        (old) => old.optionId === option.optionId && old.prompt === option.prompt,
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
 * Screens showing one picture request show one drawing, as lesson generation draws it once. Only
 * pictures the fix draws or links are held to it, and a screen staff took the picture off keeps it
 * off.
 */
function checkOneDrawing({
  lesson,
  list,
  problems,
  screens,
}: {
  lesson: ScreenLesson;
  list: ScreenList;
  problems: string[];
  screens: Screen[];
}) {
  const drawn = (screen: Screen) => Boolean(list.screens[screen.position]?.picture);

  const touched = (screen: Screen) => {
    const entry = list.screens[screen.position];

    const original =
      entry && "id" in entry ? lesson.before.screens.find(({ id }) => id === entry.id) : undefined;

    return drawn(screen) || screen.mediaAssetId !== (original?.mediaAssetId ?? null);
  };

  const shown = screens.filter(
    (screen) =>
      getPictureKey(screen) &&
      (drawn(screen) || screen.mediaAssetId) &&
      !list.screens[screen.position]?.attachment,
  );

  const groups = [...Map.groupBy(shown, (screen) => getPictureKey(screen)).values()].filter(
    (group) => group.some((screen) => touched(screen)),
  );

  for (const [first, ...others] of groups) {
    const differ = others.filter(
      (screen) =>
        first && (drawn(screen) !== drawn(first) || screen.mediaAssetId !== first.mediaAssetId),
    );

    for (const screen of differ) {
      problems.push(
        `screens[${String(screen.position)}]: it shows the same picture as screens[${String(first?.position)}] but another drawing. Give both the same picture to draw it anew, or link the same mediaAssetId.`,
      );
    }
  }
}

/**
 * One drawing per picture request, linked to every screen that asks for it, as a lesson draws a
 * picture it shows on several screens once.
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

  checkOneDrawing({ lesson, list, problems, screens });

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
