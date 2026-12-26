"use client";

import { useOpenedCompany } from "@/components/app/company-context";
import { NothingHere } from "@/components/app/nothing-here";
import { useExtracted } from "next-intl";
// oxlint-disable-next-line no-restricted-imports -- The frame knows who is there, so nobody's session ended.
import { notFound } from "next/navigation";

/**
 * A page asks before the frame around it knows who is there. Whoever works there came by something that was true once,
 * such as an email about a course that was taken back. Whoever has a way in is led to it by the frame (`CompanyDoor`).
 */
export default function PlaceNotFound() {
  const t = useExtracted();
  const status = useOpenedCompany()?.status;

  if (status === "outside") {
    return null;
  }

  if (status !== "open") {
    notFound();
  }

  return (
    <div className="pt-16 lg:pt-24">
      <NothingHere
        title={t({
          description:
            "Title of a page that is over, such as one an old email leads to, about a course that was taken back.",
          message: "This isn’t here anymore",
        })}
      />
    </div>
  );
}
