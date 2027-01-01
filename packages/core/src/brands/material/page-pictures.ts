import { isFenceEnd, readFenceStart } from "./_utils/fence-lines";

/** Code comes first, since a picture written in it is code. The lengths keep a page of half-written ones quick. */
const CODE_OR_PICTURE =
  /`[^`]+`|!\[(?<alt>[^\]]{0,500})\]\((?<address>[^\s)]{1,2000})(?:\s+"[^"]{0,500}")?\)/gu;

type PagePicture = { address: string; alt: string };

/** A page with each picture in its words written another way. */
export function replacePictures(text: string, replace: (picture: PagePicture) => string): string {
  let fence: string | null = null;

  return text
    .split(/\r?\n/u)
    .map((line) => {
      if (fence) {
        fence = isFenceEnd(line, fence) ? null : fence;
        return line;
      }

      fence = readFenceStart(line)?.fence ?? null;

      return fence
        ? line
        : line.replaceAll(CODE_OR_PICTURE, (written, alt?: string, address?: string) =>
            address === undefined ? written : replace({ address, alt: alt ?? "" }),
          );
    })
    .join("\n");
}

export function listPictures(text: string): PagePicture[] {
  const found: PagePicture[] = [];

  replacePictures(text, (picture) => {
    found.push(picture);
    return "";
  });

  return found;
}

/** What they'd show is still said, such as the name of a button that's a picture. */
export const withoutPictures = (text: string) => replacePictures(text, ({ alt }) => alt);
