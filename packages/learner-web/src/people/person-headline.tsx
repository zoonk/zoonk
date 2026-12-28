import { type ProfileHeadline } from "@zoonk/core/people/public/contract";
import { useExtracted } from "next-intl";
import { PersonLink } from "./person-link";

/** What someone does now, and where: a link once an email or the company proved it. */
export function PersonHeadline({
  hasLink = true,
  now: { brand, placeName, title },
}: {
  /** False inside something that's pressed itself. */
  hasLink?: boolean;
  now: ProfileHeadline;
}) {
  const t = useExtracted();

  return t.rich({
    description:
      "Under somebody's name: their job and where. “Application engineer at Harbor Machines”.",
    message: "{title} at <place>{placeName}</place>",
    values: {
      place: (chunks) =>
        brand && hasLink ? (
          <PersonLink className="soft-link" href={`/b/${brand.slug}`}>
            {chunks}
          </PersonLink>
        ) : (
          chunks
        ),
      placeName,
      title,
    },
  });
}
