"use client";

import { MapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "../../_components/details-drawer";
import {
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { PathStageList } from "../../journey/journey-path-list";
import { PathListProvider } from "../../journey/path-list-context";
import { type RevealedPlan } from "../onboarding-actions";

type RevealedStages = RevealedPlan["plan"]["stages"];

/**
 * A plan just made, drawn as the Plan draws it every day: its first stage open on its chapters, the
 * next two, then the rest behind their count. Nothing opens from here: Start does.
 */
export function RevealPathParts({ stages }: { stages: RevealedStages }) {
  return (
    <PathListProvider value={{ links: null }}>
      <PathStageList stages={stages} />
    </PathListProvider>
  );
}

/** Opens what the plan holds without leaving the screen. */
export function RevealPathRow({ stages }: { stages: RevealedStages }) {
  const t = useExtracted();

  return (
    <DetailsDrawer
      label={
        <>
          <ListRowIcon>
            <MapIcon />
          </ListRowIcon>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{t("Your path")}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {t("{count, plural, one {# stage} other {# stages}}", { count: stages.length })}
            </ListRowTrailing>
          </ListRowBody>
        </>
      }
      title={t("Your path")}
      trigger="row"
    >
      <RevealPathParts stages={stages} />
    </DetailsDrawer>
  );
}
