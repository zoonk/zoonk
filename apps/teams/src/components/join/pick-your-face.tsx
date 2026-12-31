"use client";

import { FacePicker } from "@/components/look/face-picker";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";

/** Under a door, for whoever wants one: nobody has to pick to come in. */
export function PickYourFace(
  props: Pick<React.ComponentProps<typeof FacePicker>, "onPick" | "person" | "picked">,
) {
  const t = useExtracted();

  return (
    <PageSection className="gap-4">
      <PageSectionTitle>
        {t({
          description:
            "Over a few drawn faces, where somebody joins a company. They may pick one for their team to see beside their name.",
          message: "How your team sees you",
        })}
      </PageSectionTitle>
      <FacePicker {...props} />
    </PageSection>
  );
}
