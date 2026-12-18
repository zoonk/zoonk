import { formatSituationValue } from "@zoonk/core/library/simulations/situation-readings";
import { type SituationWorld } from "@zoonk/core/situations/contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
import { WorldRecordDots } from "./world-row";

export type WorldHrefs = {
  back: string;
  continue: string;
  replay: (decision: { lessonId: string; stepId: string }) => string;
};

/** Each row says what it is, so a section's title is for screen readers. */
function Section({
  children,
  id,
  title,
}: {
  children: React.ReactNode;
  id: string;
  title: string;
}) {
  return (
    <PageSection aria-labelledby={id}>
      <PageSectionHeader className="sr-only">
        <PageSectionTitle id={id}>{title}</PageSectionTitle>
      </PageSectionHeader>
      <ListGroup as="ul">{children}</ListGroup>
    </PageSection>
  );
}

export function WorldScreen({
  hrefs,
  restart,
  subtitle,
  world,
}: {
  hrefs: WorldHrefs;
  restart: React.ReactNode;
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
        <Section id="world-carried" title={t("Carried over")}>
          {world.pending.map((record) => (
            <li key={`${record.record}:${record.amount}:${record.remaining}`}>
              <ListRow>
                <ListRowContent>
                  <ListRowTitle>{record.label}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing className="gap-4 font-sans text-base">
                  <WorldRecordDots count={record.count} remaining={record.remaining} />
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
        <Section id="world-rules" title={t("My rules")}>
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

      {(world.decisions.length > 0 || world.dropped.length > 0) && (
        <Section id="world-decisions" title={t("Decisions")}>
          {world.dropped.map((lesson) => (
            <li key={lesson.stepId}>
              <ListRowLink
                end={
                  <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 self-center">
                    <RotateCcwIcon aria-hidden="true" className="size-5" />
                    {t("Replay")}
                  </span>
                }
                href={hrefs.replay(lesson)}
              >
                <ListRowContent>
                  <ListRowTitle className="text-muted-foreground">
                    {lesson.lessonTitle}
                  </ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            </li>
          ))}

          {world.decisions.map((decision) => (
            <li key={decision.stepId}>
              <ListRowLink
                end={
                  <RotateCcwIcon
                    aria-hidden="true"
                    className="text-muted-foreground size-5 shrink-0 self-center"
                  />
                }
                href={hrefs.replay(decision)}
              >
                <ListRowContent>
                  <ListRowTitle>{`${decision.label} · ${decision.turn}`}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            </li>
          ))}
        </Section>
      )}

      {restart}
    </DetailLayout>
  );
}
