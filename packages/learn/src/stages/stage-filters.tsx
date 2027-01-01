"use client";

import { useExtracted } from "next-intl";
import { PageTab, PageTabs } from "../_components/page-tabs";
import { useFormatProgressShare } from "../_utils/percent";
import { type StagesLinks } from "./stages-links";

export type StageFilter = {
  /** It has a page of its own. */
  hasPage: boolean;
  /** Names it in the address, and its page when it has one. */
  key: string;
  /** As `stages` names it. */
  name: string;
  /** How much of it is done; null for one with no lesson in the plan, which only its page explains. */
  share: number | null;
};

/** An exam's subjects over its stages: each shows only its own, then leads on to its page. */
export function StageFilters({
  current,
  filters,
  links,
  onPick,
}: {
  current: string | null;
  filters: readonly StageFilter[];
  links: StagesLinks;
  onPick: (key: string | null) => void;
}) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();

  return (
    <PageTabs label={t("Subjects")}>
      <PageTab current={current === null} href={links.view(null)} onSelect={() => onPick(null)}>
        {t({
          description:
            "[stages-filter] The first choice over a plan's stages, before its subjects: the stages of every subject.",
          id: "allSubjectsStages",
          message: "All",
        })}
      </PageTab>

      {filters.map(({ hasPage, key, name, share }) =>
        share === null ? (
          <PageTab current={false} href={links.subject(key)} key={key}>
            {name}
          </PageTab>
        ) : (
          <PageTab
            count={formatShare(share)}
            current={current === key}
            href={links.view(key)}
            key={key}
            onSelect={() => onPick(key)}
            opens={
              hasPage
                ? {
                    href: links.subject(key),
                    label: t({
                      description:
                        "Read aloud on the chosen subject over a plan's stages: pressing it again opens the subject's own page.",
                      message: ", see all topics",
                    }),
                  }
                : undefined
            }
          >
            {name}
          </PageTab>
        ),
      )}
    </PageTabs>
  );
}
