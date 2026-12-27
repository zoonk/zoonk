import { toWebOwnFileUrl } from "@zoonk/utils/user-blobs";

type Pictured = { image: { thumbnailUrl: string; url: string } | null };

/** The API names a private picture by its own file route, which an image can only read through the page's own origin. */
export function withWebFiles<PicturedMap extends Pictured>(map: PicturedMap): PicturedMap {
  return {
    ...map,
    image: map.image && {
      ...map.image,
      thumbnailUrl: toWebOwnFileUrl(map.image.thumbnailUrl),
      url: toWebOwnFileUrl(map.image.url),
    },
  };
}
