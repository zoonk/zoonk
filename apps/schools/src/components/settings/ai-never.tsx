"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BanIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Each line is a rule in the code with a test of its own (`never.test.ts` in core). */
export function AiNever() {
  const t = useExtracted();

  const lines = [
    t({ description: "Something AI never does in any school.", message: "Gives a final grade" }),
    t({ description: "Something AI never does in any school.", message: "Labels a student" }),
    t({
      description: "Something AI never does in any school: no model is trained on it.",
      message: "Learns from students’ work",
    }),
    t({ description: "Something AI never does in any school.", message: "Reads faces or moods" }),
  ];

  return (
    <PageSection>
      <PageSectionTitle>{t("Never, in any school")}</PageSectionTitle>
      <ListGroup>
        {lines.map((line) => (
          <ListRow key={line}>
            <ListRowIcon>
              <BanIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{line}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
