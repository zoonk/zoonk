"use client";

import { type MistakeRule } from "@zoonk/core/language/patterns/pattern-contract";
import { type CurrentUserMistakes } from "@zoonk/core/mistakes/list-current-user-mistakes";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { CollectionPreview } from "../_components/collection-preview";
import {
  DETAIL_PRIMARY_CLASS,
  DetailAside,
  DetailContent,
  DetailLayout,
} from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PageTabsGroup } from "../_components/page-tabs";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { LearnPageBar } from "../shell/learn-bar";
import { MistakeEntryCard, getMistakeEntryLinks } from "./mistake-entry";
import { MistakeDots, MistakesTally } from "./mistakes-tally";
import { type NotebookStatus, NotebookTabs, buildNotebookHref } from "./notebook-tabs";
import { RuleContrast } from "./rule-contrast";
import { useMistakesInbox } from "./use-mistakes-inbox";

type Notebook = Extract<CurrentUserMistakes, { status: "ready" }>;
export type MistakeEntry = Notebook["mistakes"][number];

type MistakesHrefs = { lesson: string; notebook: string; practice: string };

type MistakesFilters = { nextOffset: number | null; status: NotebookStatus };

type MistakeGroup = {
  key: string;
  mistakes: MistakeEntry[];
  name: string | undefined;
  rule: MistakeRule | null;
};

/** The rules several mistakes share, each over them, then the rest by skill. */
function groupMistakes({ mistakes, rules }: Pick<Notebook, "mistakes" | "rules">): MistakeGroup[] {
  const ruled = new Set(rules.flatMap((rule) => rule.mistakeIds));

  const bySkill = Map.groupBy(
    mistakes.filter(({ id }) => !ruled.has(id)),
    ({ skill }) => skill?.id ?? "none",
  );

  return [
    ...rules.map((rule) => ({
      key: rule.id,
      mistakes: mistakes.filter(({ id }) => rule.mistakeIds.includes(id)),
      name: rule.title,
      rule,
    })),
    ...[...bySkill].map(([key, group]) => ({
      key,
      mistakes: group,
      name: group[0]?.skill?.name,
      rule: null,
    })),
  ];
}

function GroupRule({ rule }: { rule: MistakeRule }) {
  return (
    <li className="lg:max-w-column flex flex-col gap-3 py-4 lg:pt-1" data-slot="mistakes-rule">
      <p className="text-reading leading-relaxed">{rule.rule}</p>
      <RuleContrast contrast={rule.contrast} />
    </li>
  );
}

function NotebookHero({ counts }: { counts: Notebook["counts"] }) {
  const t = useExtracted();

  return (
    <DetailHero>
      <DetailHeroText>
        <DetailTitle>{t("Mistakes notebook")}</DetailTitle>
      </DetailHeroText>
      <MistakesTally fixed={counts.fixed} open={counts.open} />
    </DetailHero>
  );
}

function PracticeBar({ hrefs, notebook }: { hrefs: MistakesHrefs; notebook: Notebook }) {
  const t = useExtracted();

  const { ready, resume } = notebook.availability;

  if (!resume && ready === 0) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterLink
          className={DETAIL_PRIMARY_CLASS}
          href={hrefs.practice}
          // Practice picks a fresh set of mistakes when it opens, so it isn't prefetched.
          prefetch={false}
          size="lg"
        >
          {resume
            ? t("Continue practice")
            : t({
                description:
                  "Opens practice on the mistakes that are ready to fix, saying how many, such as “Practice 3 mistakes”.",
                message: "Practice {count, plural, one {# mistake} other {# mistakes}}",
                values: { count: ready },
              })}
        </EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}

function MistakesInbox({
  groups,
  hrefs,
  openLesson,
  status,
  trueFalseLabels,
}: {
  groups: MistakeGroup[];
  hrefs: MistakesHrefs;
  openLesson: (mistakeId: string) => Promise<boolean>;
  status: NotebookStatus;
  trueFalseLabels: Notebook["trueFalseLabels"];
}) {
  const t = useExtracted();
  const keys = groups.map((group) => group.key);
  const { isInbox, isShown, select } = useMistakesInbox(keys);
  const rowsStyle: CSSPropertiesWithVariables = { "--skills": groups.length };

  return (
    <div
      className="flex flex-col lg:grid lg:grid-cols-[minmax(20rem,1fr)_minmax(0,calc(var(--container-column)+2rem+1px))] lg:grid-rows-[repeat(var(--skills),auto)_1fr] lg:items-start lg:gap-x-8 lg:*:data-shown:border-t-transparent lg:[&>[data-shown]+section+button]:border-t-transparent [&>button+button]:border-t [&>section+button]:border-t"
      data-slot="mistakes-inbox"
      style={rowsStyle}
    >
      {groups.map(({ key, mistakes, rule, ...group }) => {
        const open = isShown(key);
        const name = group.name ?? t("Other questions");
        const panelId = `mistakes-skill-${key}`;

        return (
          <Fragment key={key}>
            <button
              aria-controls={panelId}
              // Beside its mistakes a skill is picked, and pressing it again changes nothing: only
              // a fold says it opens and closes.
              aria-current={isInbox && open ? "true" : undefined}
              aria-expanded={isInbox ? undefined : open}
              data-shown={open || undefined}
              className={cn(
                LIST_ROW_INTERACTIVE_CLASS,
                "group/skill lg:data-held:before:bg-muted lg:col-start-1",
                open && "lg:before:bg-muted",
              )}
              onClick={() => select(key)}
              type="button"
            >
              <ListRowBody>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
                {status !== "unavailable" && (
                  <ListRowTrailing>
                    <MistakeDots count={mistakes.length} fixed={status === "fixed"} />
                  </ListRowTrailing>
                )}
              </ListRowBody>
              <FoldChevron className="lg:hidden" />
            </button>

            <section
              aria-label={name}
              className="pb-2 lg:col-start-2 lg:row-span-full lg:min-h-full lg:border-l lg:pb-0 lg:pl-8"
              hidden={!open}
              id={panelId}
            >
              <ul className="flex flex-col">
                {rule && <GroupRule rule={rule} />}
                {mistakes.map((mistake, index) => (
                  <MistakeEntryCard
                    continued={
                      mistake.snapshot.set !== null &&
                      mistake.snapshot.set !== undefined &&
                      mistakes[index - 1]?.snapshot.set?.id === mistake.snapshot.set.id
                    }
                    key={mistake.id}
                    links={getMistakeEntryLinks({ hrefs, mistake })}
                    mistake={mistake}
                    openLesson={openLesson}
                    trueFalseLabels={trueFalseLabels}
                  />
                ))}
              </ul>
            </section>
          </Fragment>
        );
      })}
    </div>
  );
}

function EmptyNotebook({ status }: { status: NotebookStatus }) {
  const t = useExtracted();

  if (status === "unavailable") {
    return <p className="text-muted-foreground text-sm">{t("No unavailable questions.")}</p>;
  }

  return (
    <div className="flex flex-col gap-8" data-slot="mistakes-empty">
      <p className="text-muted-foreground text-sm">
        {status === "fixed"
          ? t("Mistakes you fix in practice show up here.")
          : t("Mistakes from your lessons and reviews show up here.")}
      </p>
      <CollectionPreview kind={status} />
    </div>
  );
}

export function MistakesNotebookBar() {
  const t = useExtracted();
  const { today } = useLearnRoutes();

  return (
    <LearnPageBar back={{ href: today }} listed="learner" root title={t("Mistakes notebook")} />
  );
}

export function MistakesNotebook({
  filters,
  hrefs,
  notebook,
  openLesson,
}: {
  filters: MistakesFilters;
  hrefs: MistakesHrefs;
  notebook: Notebook;
  openLesson: (mistakeId: string) => Promise<boolean>;
}) {
  const t = useExtracted();
  const { counts } = notebook;
  const { status } = filters;
  const groups = groupMistakes(notebook);

  return (
    <DetailLayout
      bar={<MistakesNotebookBar />}
      bottomBar={<PracticeBar hrefs={hrefs} notebook={notebook} />}
      data-slot="mistakes-notebook"
    >
      <DetailAside>
        <NotebookHero counts={counts} />
      </DetailAside>

      <PageTabsGroup>
        <NotebookTabs
          notebookHref={hrefs.notebook}
          status={status}
          unavailable={counts.unavailable}
        />

        <DetailContent>
          {status === "unavailable" && groups.length > 0 && (
            <p className="text-muted-foreground text-sm">
              {t(
                "These questions changed or were removed, so you no longer need to practice them.",
              )}
            </p>
          )}

          {groups.length > 0 ? (
            <section
              aria-label={status === "fixed" ? t("What you fixed") : t("What you got wrong")}
            >
              <MistakesInbox
                groups={groups}
                hrefs={hrefs}
                key={status}
                openLesson={openLesson}
                status={status}
                trueFalseLabels={notebook.trueFalseLabels}
              />
            </section>
          ) : (
            <EmptyNotebook status={status} />
          )}

          {filters.nextOffset !== null && (
            <LearnLink
              className={buttonVariants({ className: "self-start", variant: "outline" })}
              href={buildNotebookHref({
                ...filters,
                notebook: hrefs.notebook,
                offset: filters.nextOffset,
              })}
            >
              {t("Show more")}
            </LearnLink>
          )}
        </DetailContent>
      </PageTabsGroup>
    </DetailLayout>
  );
}
