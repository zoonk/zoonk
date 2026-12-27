"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { GraduationCapIcon, type LucideIcon, SchoolIcon, UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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

  const kinds: { icon: LucideIcon; kind: SchoolKind; label: string }[] = [
    { icon: SchoolIcon, kind: "school", label: t("A school") },
    { icon: GraduationCapIcon, kind: "university", label: t("A university or a college") },
    {
      icon: UserIcon,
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
      start={<StepBack onBack={onBack} />}
      title={t({
        description: "Asked of whoever sets Zoonk up: a school, a university, or one teacher.",
        message: "Who’s going to use Zoonk?",
      })}
    >
      <ListGroup>
        {kinds.map(({ icon: Icon, kind, label }) => (
          <ListRowButton
            aria-busy={opening && kind === "alone"}
            disabled={opening}
            key={kind}
            onClick={() => onPick(kind)}
          >
            <ListRowIcon>
              <Icon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{label}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
      </ListGroup>
    </StepPage>
  );
}
