import { readAddress } from "@/lib/read-address";
import { UNLISTED_ADDRESS } from "@/lib/unlisted";
import { initialsOf } from "@zoonk/ui/lib/person-initials";
import {
  SHARE_CARD_MUTED,
  SHARE_CARD_SIZE,
  ShareCard,
} from "@zoonk/ui/patterns/share-card/share-card";
import { ImageResponse } from "next/og";

const LONGEST_LARGE_LINE = 60;
const TEXT = { large: 84, small: 60 };

export function generateStaticParams() {
  return [{ address: UNLISTED_ADDRESS }];
}

function Initials({ name }: { name: string }) {
  return (
    <div
      style={{
        alignItems: "center",
        background: "#f2f2f1",
        borderRadius: 36,
        color: SHARE_CARD_MUTED,
        display: "flex",
        fontSize: 28,
        height: 72,
        justifyContent: "center",
        width: 72,
      }}
    >
      {initialsOf(name)}
    </div>
  );
}

/** What a shared link shows: who they are, their line and their address. */
export async function GET(_request: Request, { params }: RouteContext<"/[address]/share-card">) {
  const { address } = await params;
  const person = (await readAddress(address))?.person;

  if (!person) {
    return new Response(null, { status: 404 });
  }

  const words = person.line ?? person.name;

  return new ImageResponse(
    <ShareCard
      address={person.host}
      mark={<Initials name={person.name} />}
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
