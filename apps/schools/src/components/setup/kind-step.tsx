"use client";

import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";
import { type PictureKind } from "../look/kind-stickers";
import { StepBack } from "./step-back";
import { StepPage } from "./step-page";

export type SchoolKind = "alone" | "school" | "university";

/** What it's for, which no list of ours says about a name somebody typed. */
export function KindStep({
  onBack,
  onPick,
  opening,
}: {
  onBack: () => void;
  onPick: (kind: SchoolKind) => void;
  opening: boolean;
}) {
  const t = useExtracted();

  const kinds: { icon: PictureKind; kind: SchoolKind; label: string }[] = [
    { icon: "school", kind: "school", label: t("A school") },
    { icon: "training", kind: "university", label: t("A university or a college") },
    {
      icon: "wall",
      kind: "alone",
      label: t({
        description:
          "A teacher who sets this up for their own classes, with no school behind them.",
        message: "Just me and my students",
      }),
    },
  ];

  return (
    <StepPage
      picture={null}
      wide
      start={<StepBack onBack={onBack} />}
      title={t({
        description: "Asked of whoever sets Zoonk up: a school, a university, or one teacher.",
        message: "Who’s going to use Zoonk?",
      })}
    >
      <Doors>
        {kinds.map(({ icon, kind, label }) => (
          <Door
            title={label}
            key={kind}
            kind={icon}
            open={opening ? undefined : { onClick: () => onPick(kind) }}
          />
        ))}
      </Doors>
    </StepPage>
  );
}
