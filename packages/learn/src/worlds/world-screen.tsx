"use client";

import { formatSituationValue } from "@zoonk/core/library/simulations/situation-readings";
import { type SituationWorld } from "@zoonk/core/situations/contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { cn } from "@zoonk/ui/lib/utils";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { DetailLayout } from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { useAppLocale } from "../_utils/locale";
import { LearnPageBar } from "../shell/learn-bar";

export type WorldHrefs = { back: string; continue: string; lesson: (lessonId: string) => string };

/** A record's turns as dots: filled for each one done, empty for each still to run. */
function RecordDots({ done, total }: { done: number; total: number }) {
  return (
    <span aria-hidden="true" className="flex gap-1.5">
      {Array.from({ length: total }, (_, index) => (
        <span
          className={cn("size-2.5 rounded-full", index < done ? "bg-foreground" : "bg-muted")}
          key={index}
        />
      ))}
    </span>
  );
}

function Section({ children, title }: { children: React.ReactNode; title: string }) {
  const id = useId();

  return (
    <PageSection aria-labelledby={id}>
      <PageSectionHeader>
        <PageSectionTitle id={id}>{title}</PageSectionTitle>
      </PageSectionHeader>
      <ListGroup as="ul">{children}</ListGroup>
    </PageSection>
  );
}

/**
 * A learner's world in a goal: what their decisions carried (values and records still running),
 * the rules they saved and each decision they kept, which opens its lesson again. Starting over
 * returns the world to its seed and keeps their rules.
 */
export function WorldScreen({
  hrefs,
  onRestart,
  restarting,
  subtitle,
  world,
}: {
  hrefs: WorldHrefs;
  onRestart: () => void;
  restarting: boolean;
  subtitle: string | null;
  world: SituationWorld;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const carried = world.values.length > 0 || world.pending.length > 0;

  return (
    <DetailLayout
      bar={<LearnPageBar back={{ href: hrefs.back }} title={world.title} />}
      bottomBar={
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={hrefs.continue}>{t("Continue")}</EnterLink>
          </BottomBarActions>
        </BottomBar>
      }
      measure="list"
    >
      <DetailHero>
        <DetailHeroText>
          {subtitle && <p className="text-muted-foreground text-sm">{subtitle}</p>}
          <DetailTitle>{world.title}</DetailTitle>
        </DetailHeroText>
      </DetailHero>

      {carried && (
        <Section title={t("Carried over")}>
          {world.pending.map((record) => (
            <li key={`${record.record}:${record.amount}:${record.remaining}`}>
              <ListRow>
                <ListRowContent>
                  <ListRowTitle>{record.label}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing className="gap-4 font-sans text-base">
                  <RecordDots done={record.count - record.remaining} total={record.count} />
                  <span className="sr-only">
                    {t("{done} of {total}", {
                      done: String(record.count - record.remaining),
                      total: String(record.count),
                    })}
                  </span>
                  <span className="tabular-nums">
                    {formatSituationValue(record.unit, Math.abs(record.amount), locale)}
                  </span>
                </ListRowTrailing>
              </ListRow>
            </li>
          ))}

          {world.values.map((value) => (
            <li key={value.quantity}>
              <ListRow>
                <ListRowContent>
                  <ListRowTitle>{value.label}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing className="font-sans text-base tabular-nums">
                  {formatSituationValue(value.unit, value.value, locale)}
                </ListRowTrailing>
              </ListRow>
            </li>
          ))}
        </Section>
      )}

      {world.rules.length > 0 && (
        <Section title={t("My rules")}>
          {world.rules.map((rule) => (
            <li key={rule.slot}>
              <ListRow>
                <ListRowContent>
                  <ListRowTitle className="whitespace-normal">
                    {[
                      `${rule.beforeTrigger} ${rule.triggerLabel},`,
                      rule.beforeAction,
                      rule.actionLabel,
                      formatSituationValue(rule.unit, rule.value, locale),
                      rule.afterAmount,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  </ListRowTitle>
                </ListRowContent>
              </ListRow>
            </li>
          ))}
        </Section>
      )}

      {world.decisions.length > 0 && (
        <Section title={t("Decisions")}>
          {world.decisions.map((decision) => (
            <li key={decision.stepId}>
              <ListRowLink
                end={<RotateCcwIcon aria-hidden="true" className="text-muted-foreground size-5" />}
                href={hrefs.lesson(decision.lessonId)}
              >
                <ListRowContent>
                  <ListRowTitle>{`${decision.label} · ${decision.turn}`}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            </li>
          ))}
        </Section>
      )}

      <Button className="self-center" disabled={restarting} onClick={onRestart} variant="ghost">
        <RotateCcwIcon aria-hidden="true" />
        {t("Start over")}
      </Button>
    </DetailLayout>
  );
}
