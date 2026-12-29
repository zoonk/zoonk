import { getHost } from "@/lib/page-metadata";
import { readPersonAt } from "@/lib/read-address";
import { UNLISTED_ADDRESS } from "@/lib/unlisted";
import { readPngDataUrl } from "@zoonk/core/images/drawable-image";
import { satoriFonts } from "@zoonk/core/images/satori-fonts";
import {
  PersonShareCard,
  SHARE_CARD_PHOTO_SIZE,
} from "@zoonk/ui/patterns/share-card/person-share-card";
import { SHARE_CARD_SIZE } from "@zoonk/ui/patterns/share-card/share-card";
import { ImageResponse } from "next/og";

/** Vercel bundles routes by their limits, so one of its own keeps sharp and fonts out of the pages'. */
export const maxDuration = 10;

export function generateStaticParams() {
  return [{ address: UNLISTED_ADDRESS }];
}

export async function GET(_request: Request, { params }: RouteContext<"/[address]/share-card">) {
  const { address } = await params;
  const person = await readPersonAt(address);

  if (!person) {
    return new Response(null, { status: 404 });
  }

  const { line, name, photoUrl } = person;

  return new ImageResponse(
    <PersonShareCard
      address={getHost(person)}
      line={line}
      name={name}
      photo={await readPngDataUrl({ maxEdge: SHARE_CARD_PHOTO_SIZE * 2, url: photoUrl })}
    />,
    { ...SHARE_CARD_SIZE, fonts: satoriFonts },
  );
}
