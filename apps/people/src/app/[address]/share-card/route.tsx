import { getHost } from "@/lib/page-metadata";
import { readPersonAt } from "@/lib/read-address";
import { UNLISTED_ADDRESS } from "@/lib/unlisted";
import { fetchImage, getPngDataUrl } from "@zoonk/core/images/drawable-image";
import { initialsOf } from "@zoonk/ui/lib/person-initials";
import {
  SHARE_CARD_MUTED,
  SHARE_CARD_SIZE,
  ShareCard,
} from "@zoonk/ui/patterns/share-card/share-card";
import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";

const LONGEST_LARGE_LINE = 60;
const TEXT = { large: 84, small: 60 };

export function generateStaticParams() {
  return [{ address: UNLISTED_ADDRESS }];
}

const MARK = { borderRadius: 36, height: 72, width: 72 };

/** Cached, since Next.js keeps this picture and refuses a route that fetches while it's drawn. */
async function readPhoto(url: string) {
  "use cache";

  cacheLife("page");

  const image = await fetchImage(url);
  return image ? getPngDataUrl({ image, maxEdge: MARK.width * 2 }) : null;
}

/** `PersonPhoto`, as `next/og` can draw it. */
function Photo({ name, photo }: { name: string; photo: string | null }) {
  return photo ? (
    // oxlint-disable-next-line next/no-img-element -- `next/og` draws plain images only.
    <img alt="" height={MARK.height} src={photo} style={MARK} width={MARK.width} />
  ) : (
    <div
      style={{
        ...MARK,
        alignItems: "center",
        background: "#f2f2f1",
        color: SHARE_CARD_MUTED,
        display: "flex",
        fontSize: 28,
        justifyContent: "center",
      }}
    >
      {initialsOf(name)}
    </div>
  );
}

/** What a shared link shows: who they are, their line and their address. */
export async function GET(_request: Request, { params }: RouteContext<"/[address]/share-card">) {
  const { address } = await params;
  const person = await readPersonAt(address);

  if (!person) {
    return new Response(null, { status: 404 });
  }

  const photo = person.photoUrl && (await readPhoto(person.photoUrl));
  const words = person.line ?? person.name;

  return new ImageResponse(
    <ShareCard
      address={getHost(person)}
      mark={<Photo name={person.name} photo={photo} />}
      name={person.name}
      titleStyle={{
        fontSize: words.length > LONGEST_LARGE_LINE ? TEXT.small : TEXT.large,
        lineHeight: 1.1,
      }}
    >
      {words}
    </ShareCard>,
    SHARE_CARD_SIZE,
  );
}
