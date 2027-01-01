import { initialsOf } from "../../lib/person-initials";
import { SHARE_CARD_INKS, ShareCard } from "./share-card";

const LONGEST_LARGE_LINE = 60;
const TEXT = { large: 84, small: 60 };

export const SHARE_CARD_PHOTO_SIZE = 72;

const MARK = {
  borderRadius: SHARE_CARD_PHOTO_SIZE / 2,
  height: SHARE_CARD_PHOTO_SIZE,
  width: SHARE_CARD_PHOTO_SIZE,
};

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
        color: SHARE_CARD_INKS.muted,
        display: "flex",
        fontSize: 28,
        justifyContent: "center",
      }}
    >
      {initialsOf(name)}
    </div>
  );
}

/** What a link to somebody's page shows: who they are, their line and the page's address. */
export function PersonShareCard({
  address,
  line,
  name,
  photo,
}: {
  address: string;
  line: string | null;
  name: string;
  /** As a data URL. */
  photo: string | null;
}) {
  const words = line ?? name;

  return (
    <ShareCard
      address={address}
      mark={<Photo name={name} photo={photo} />}
      name={name}
      titleStyle={{
        fontSize: words.length > LONGEST_LARGE_LINE ? TEXT.small : TEXT.large,
        lineHeight: 1.1,
      }}
    >
      {words}
    </ShareCard>
  );
}
