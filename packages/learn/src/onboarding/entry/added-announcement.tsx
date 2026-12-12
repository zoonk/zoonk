"use client";

import { useExtracted } from "next-intl";
import { type AttachedSource } from "../onboarding-actions";

/** Read by screen readers once material is in; keyed, so a second "Your text" is heard too. */
export function AddedAnnouncement({ added }: { added: AttachedSource | null }) {
  const t = useExtracted();

  return (
    <p className="sr-only" role="status">
      {added && (
        <span key={added.id}>
          {t({
            description:
              "Read by screen readers once material is added. {title} is a file's name, a link or “Your text”.",
            message: "Added to your material: {title}",
            values: { title: added.title || t("Your text") },
          })}
        </span>
      )}
    </p>
  );
}
