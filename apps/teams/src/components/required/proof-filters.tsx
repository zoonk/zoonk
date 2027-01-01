"use client";

import { getProofPath, readShown } from "@/lib/shown-proof";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useParams } from "next/navigation";
import { useOptimistic, useTransition } from "react";

/** As far back as any of the laws we know wants a record kept. */
const YEARS = 7;

/** The choice of a training kept by its own name, which has no id. */
const NAMED = "named";

function listYears(today: string): string[] {
  const year = Number(today.slice(0, "2027".length));
  return Array.from({ length: YEARS }, (_, index) => String(year - index));
}

/**
 * What's under them waits for what was picked: while the boxes already say it, a press there would print or share the
 * records of the page before.
 */
export function ProofFilters({
  children,
  company,
  groups,
  today,
  trainings,
}: {
  /** The records, and what's done with them. */
  children: React.ReactNode;
  company: string;
  groups: readonly { id: string; name: string }[];
  today: string;
  trainings: readonly { id: string; title: string }[];
}) {
  const t = useExtracted();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { shown: parts } = useParams<{ shown?: string[] }>();
  const shown = readShown(parts) ?? {};
  const { looseTitle } = shown;
  const [trainingId = looseTitle ? NAMED : ""] = shown.trainingIds ?? [];

  // Shown as it's picked. Until the page is there, the one before it would stand in the box, and a pick made as the
  // page wakes up would be taken back.
  const [{ team, training, year }, setPicked] = useOptimistic({
    team: shown.groupId ?? "",
    training: trainingId,
    year: shown.from?.slice(0, "2027".length) ?? "",
  });

  const everything = t({
    description:
      "Shows the records of every training people have to take, by law or by the company's own rule.",
    message: "Everything required",
  });

  const everyTeam = t({
    description: "Shows the records of everybody at the company, whichever team they're in.",
    message: "Every team",
  });

  const show = (changed: { team?: string; training?: string; year?: string }) => {
    const next = { team, training, year, ...changed };

    startTransition(() => {
      setPicked(next);

      router.replace(
        getProofPath(company, {
          ...(next.team && { groupId: next.team }),
          ...(next.training === NAMED && { looseTitle }),
          ...(next.training && next.training !== NAMED && { trainingIds: [next.training] }),
          ...(next.year && { from: `${next.year}-01-01` }),
        }),
        { scroll: false },
      );
    });
  };

  return (
    <>
      <div
        aria-busy={pending}
        className="flex flex-wrap items-start gap-2 *:max-w-full *:first:min-w-[min(100%,10rem)] *:first:flex-1 sm:*:first:flex-none"
      >
        <NativeSelect
          aria-label={t({
            description: "Names a choice: which training's records are shown.",
            message: "Which training",
          })}
          onChange={(event) => show({ training: event.target.value })}
          value={training}
          wrappingValue={
            (training === NAMED
              ? looseTitle
              : trainings.find(({ id }) => id === training)?.title) ?? everything
          }
        >
          <NativeSelectOption value="">{everything}</NativeSelectOption>
          {looseTitle && <NativeSelectOption value={NAMED}>{looseTitle}</NativeSelectOption>}
          {trainings.map(({ id, title }) => (
            <NativeSelectOption key={id} value={id}>
              {title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {groups.length > 0 && (
          <NativeSelect
            aria-label={t({
              description: "Names a choice: which team's records are shown.",
              message: "Which team",
            })}
            onChange={(event) => show({ team: event.target.value })}
            value={team}
            wrappingValue={groups.find(({ id }) => id === team)?.name ?? everyTeam}
          >
            <NativeSelectOption value="">{everyTeam}</NativeSelectOption>
            {groups.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <NativeSelect
          aria-label={t({
            description: "Names a choice: which year's records are shown.",
            message: "Which year",
          })}
          onChange={(event) => show({ year: event.target.value })}
          value={year}
        >
          <NativeSelectOption value="">
            {t({ description: "Shows the records of every year there is.", message: "All years" })}
          </NativeSelectOption>
          {listYears(today).map((shownYear) => (
            <NativeSelectOption key={shownYear} value={shownYear}>
              {shownYear}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="contents" inert={pending}>
        {children}
      </div>
    </>
  );
}
