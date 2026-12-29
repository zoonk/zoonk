import { getPersonStaticParams } from "@/data/catalog/catalog-static-params";
import { readPngDataUrl } from "@zoonk/core/images/drawable-image";
import { satoriFonts } from "@zoonk/core/images/satori-fonts";
import { getPublicPerson } from "@zoonk/core/people/public/get-public-person";
import {
  PersonShareCard,
  SHARE_CARD_PHOTO_SIZE,
} from "@zoonk/ui/patterns/share-card/person-share-card";
import { SHARE_CARD_SIZE } from "@zoonk/ui/patterns/share-card/share-card";
import { ImageResponse } from "next/og";

/** Vercel bundles routes by their limits, so one of its own keeps sharp and fonts out of the pages'. */
export const maxDuration = 10;

export function generateStaticParams() {
  return getPersonStaticParams();
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[lang]/people/[username]/share-card">,
) {
  const { username } = await params;
  const person = await getPublicPerson(username);

  if (!person) {
    return new Response(null, { status: 404 });
  }

  const { addresses, line, name, photoUrl } = person;

  return new ImageResponse(
    <PersonShareCard
      address={addresses.page.label}
      line={line}
      name={name}
      photo={await readPngDataUrl({ maxEdge: SHARE_CARD_PHOTO_SIZE * 2, url: photoUrl })}
    />,
    { ...SHARE_CARD_SIZE, fonts: satoriFonts },
  );
}
