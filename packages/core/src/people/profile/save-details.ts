import "server-only";
import { type Profile, eq, tables } from "@zoonk/db";
import { isUploadedPicture } from "../_utils/uploaded-picture";
import { type PageWord } from "../safety/refused-words";
import { type PageWriter, changeOwnPage } from "./_utils/change-own-page";
import { differs } from "./_utils/page-writes";
import { type PageDetailsInput } from "./inputs";

type Details = Partial<
  Pick<Profile, "contact" | "isSearchable" | "line" | "place" | "showsBelt" | "showsPhoto">
>;

/** An empty text takes it off, since Apple's client can't send a null. */
function toDetails(input: PageDetailsInput): Details {
  const { contact, line, place, ...switches } = input;

  return {
    ...switches,
    ...(contact !== undefined && { contact: contact || null }),
    ...(line !== undefined && { line: line || null }),
    ...(place !== undefined && { place: place || null }),
  };
}

/** The words at the top have no row, so each goes by its field's name. */
function toWords({ next, saved }: { next: Details; saved: Profile | null }): PageWord[] {
  return (["contact", "line", "place"] as const).flatMap((id) => {
    const text = next[id];
    return text && text !== saved?.[id] ? [{ id, text }] : [];
  });
}

/** Only a photo of ours can be shown, so a switch turned on now never publishes one sent later. */
async function canShowPhoto({ tx, userId }: PageWriter): Promise<boolean> {
  const user = await tx.query.users.findFirst({ columns: { image: true }, where: { id: userId } });
  return isUploadedPicture(user?.image ?? null);
}

/** The words and switches at the top of one's own page. Only what's sent changes. */
export async function saveOwnPageDetails(input: PageDetailsInput) {
  return changeOwnPage({ about: Object.keys(input), input }, async ({ about, tx, userId }) => {
    const kept = Object.fromEntries(
      Object.entries(input).filter(([field]) => about.includes(field)),
    );

    const details = toDetails(kept);
    const canShow = !details.showsPhoto || (await canShowPhoto({ tx, userId }));
    const next = canShow ? details : { ...details, showsPhoto: false };

    const saved = await tx.query.profiles.findFirst({ where: { userId } });

    if (Object.keys(next).length === 0 || (saved && !differs(saved, next))) {
      return { changed: false, id: null, status: "saved" };
    }

    await (saved
      ? tx.update(tables.profiles).set(next).where(eq(tables.profiles.userId, userId))
      : tx.insert(tables.profiles).values({ ...next, userId }));

    return {
      changed: true,
      id: null,
      shows: toWords({ next, saved: saved ?? null }),
      status: "saved",
    };
  });
}
