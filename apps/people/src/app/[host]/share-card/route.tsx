import { readAddress } from "@/lib/read-address";
import { UNLISTED_HOST } from "@/lib/unlisted";
import { initialsOf } from "@zoonk/ui/lib/person-initials";
import { ImageResponse } from "next/og";

const SIZE = { height: 630, width: 1200 };
const INK = "#111113";
const MUTED = "#6b6b70";
const PADDING = 80;

const LONGEST_LARGE_LINE = 60;
const TEXT = { large: 84, small: 60 };

export function generateStaticParams() {
  return [{ host: UNLISTED_HOST }];
}

/** What a shared link shows: who they are, their line and their address. */
export async function GET(_request: Request, { params }: RouteContext<"/[host]/share-card">) {
  const { host } = await params;
  const person = (await readAddress(host))?.person;

  if (!person) {
    return new Response(null, { status: 404 });
  }

  const words = person.line ?? person.name;

  return new ImageResponse(
    <div
      style={{
        background: "#ffffff",
        color: INK,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: PADDING,
        width: "100%",
      }}
    >
      <div style={{ alignItems: "center", display: "flex", gap: 24 }}>
        <div
          style={{
            alignItems: "center",
            background: "#f2f2f1",
            borderRadius: 36,
            color: MUTED,
            display: "flex",
            fontSize: 28,
            height: 72,
            justifyContent: "center",
            width: 72,
          }}
        >
          {initialsOf(person.name)}
        </div>
        <div style={{ fontSize: 40 }}>{person.name}</div>
      </div>
      <div
        lang={person.language}
        style={{
          display: "flex",
          fontSize: words.length > LONGEST_LARGE_LINE ? TEXT.small : TEXT.large,
          letterSpacing: "-0.036em",
          lineHeight: 1.1,
        }}
      >
        {words}
      </div>
      <div style={{ color: MUTED, display: "flex", fontSize: 32 }}>{person.host}</div>
    </div>,
    SIZE,
  );
}
