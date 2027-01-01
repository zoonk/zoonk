import "server-only";
import { storeAttachment } from "../../attachments/_utils/store-attachment";
import { type MaterialVideo } from "../../material/material-contract";
import { takeVideo } from "../../material/page-video";
import { MATERIAL_LIMITS } from "../contract";
import { openPagePictures } from "./open-page-pictures";
import { type OpenedVideo, openPageVideo } from "./open-page-video";

export type LessonPage = { text: string; title: string; url: string | null };

export type OpenedPages = {
  pages: LessonPage[];
  pictureIds: string[];
  /** The pages' own, when one has a video that opens. */
  video: MaterialVideo | null;
};

/** As the writer's instructions call it. */
const VIDEO_TITLE = "The video on this page";

/** Pictures the person sent themselves, after the pages' own, where no page says what they show. */
function withOwnPictures(
  opened: { pages: LessonPage[]; pictureIds: string[] },
  own: readonly string[],
): { pages: LessonPage[]; pictureIds: string[] } {
  if (own.length === 0) {
    return opened;
  }

  const first = opened.pictureIds.length + 1;
  const text = own.map((_id, index) => `[picture ${first + index}]`).join("\n");

  return {
    pages: [...opened.pages, { text, title: "Pictures from the team", url: null }],
    pictureIds: [...opened.pictureIds, ...own],
  };
}

/** Its stills go after every other picture, each over what's said while it's on the screen. */
function withVideo(
  opened: { pages: LessonPage[]; pictureIds: string[] },
  video: OpenedVideo | null,
): OpenedPages {
  if (!video) {
    return { ...opened, video: null };
  }

  const { posterId, stills, url } = video;
  const first = opened.pictureIds.length + 1;
  const text = stills.map(({ words }, index) => `[picture ${first + index}] ${words}`).join("\n\n");

  return {
    pages: [...opened.pages, ...(text ? [{ text, title: VIDEO_TITLE, url: null }] : [])],
    pictureIds: [...opened.pictureIds, ...stills.map(({ pictureId }) => pictureId)],
    video: {
      moments: Object.fromEntries(
        stills.map(({ end, pictureId, start }) => [pictureId, { end, start }]),
      ),
      posterId,
      url,
    },
  };
}

/** Pages with their pictures and their video opened, each picture kept for the lesson to show. */
export async function openLessonPages({
  actor,
  language,
  own,
  pages,
}: {
  actor: { organizationId: string; userId: string };
  language: string;
  own: readonly string[];
  pages: readonly LessonPage[];
}): Promise<OpenedPages> {
  const keep = async (picture: Uint8Array) => {
    const stored = await storeAttachment({ actor, picture });
    return stored && "id" in stored ? stored.id : null;
  };

  const taken = pages.map((page) => ({ page, ...takeVideo(page.text) }));

  const pictured = withOwnPictures(
    await openPagePictures({
      keep,
      most: MATERIAL_LIMITS.pictures - own.length,
      pages: taken.map(({ page, text }) => ({ ...page, text })),
    }),
    own,
  );

  const address = taken.find((one) => one.address !== null)?.address;

  return withVideo(
    pictured,
    address
      ? await openPageVideo({
          address,
          keep,
          language,
          most: MATERIAL_LIMITS.pictures - pictured.pictureIds.length,
        })
      : null,
  );
}
