"use client";

import { useCourseRefusals } from "@/components/courses/use-refusals";
import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { useLanguageName } from "@/components/given/given-title";
import { useNames } from "@/components/people/list-notes";
import { useChange } from "@/components/use-change";
import { addLanguageAction } from "@/lib/actions/training-actions";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { formatMoney } from "@zoonk/utils/math-answer";
import {
  BanknoteIcon,
  ClockIcon,
  DoorOpenIcon,
  LanguagesIcon,
  type LucideIcon,
  MailXIcon,
  PenLineIcon,
  UserCheckIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type Thing } from "./giving";
import { type Preview } from "./use-preview";

const CENTS = 100;

function Note({ children, icon: Icon }: { children: React.ReactNode; icon: LucideIcon }) {
  return (
    <li className="flex items-start gap-2">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </li>
  );
}

/** Lessons already written add nothing. */
function PracticeNote({ currency, people, practice }: Preview) {
  const t = useExtracted();
  const locale = useAppLocale();
  const known = BILL_CURRENCIES.find((item) => item === currency);

  if (!practice || !known || people === 0) {
    return null;
  }

  const price = TEAM_PRICES[known][practice === "phone" ? "call" : "chat"];
  const amount = formatMoney({ currency: known, locale, value: (price * people) / CENTS });

  return (
    <Note icon={BanknoteIcon}>
      {practice === "phone"
        ? t({
            description:
              "What giving a course costs in AI, about. {amount} is money, such as $2.50.",
            message:
              "About {amount} of AI, for {count, plural, one {# practice call} other {# practice calls}}",
            values: { amount, count: people },
          })
        : t({
            description:
              "What giving a course costs in AI, about. {amount} is money, such as $2.50.",
            message:
              "About {amount} of AI, for {count, plural, one {# practice chat} other {# practice chats}}",
            values: { amount, count: people },
          })}
    </Note>
  );
}

type Asking = {
  company: string;
  cost: WritingCost | null;
  onAsked: () => Promise<void>;
  thing: Thing;
};

/** They get it once it's there. */
function WriteLanguage({
  company,
  cost,
  language,
  lessons,
  onAsked,
  trainingId,
}: Omit<Asking, "cost" | "thing"> & {
  cost: WritingCost;
  language: SupportedLocale;
  lessons: number;
  trainingId: string;
}) {
  const t = useExtracted();
  const nameOf = useLanguageName();
  const toPrice = useWritingPrice(cost);
  const refusals = useCourseRefusals();
  const { change, pending } = useChange();

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        busy={pending}
        onClick={() =>
          change(
            async () => {
              const asked = await addLanguageAction(company, {
                language,
                requestId: crypto.randomUUID(),
                trainingId,
              });

              await onAsked();
              return asked;
            },
            { refusals },
          )
        }
        size="sm"
        variant="outline"
      >
        {t({
          description:
            "A button. Has a course written in a language some people read. {language} is that language.",
          message: "Write it in {language}",
          values: { language: nameOf(language) },
        })}
      </Button>
      {toPrice(lessons)}
    </span>
  );
}

function MissingLanguage({
  cost,
  instead,
  language: { language, names, people, state },
  lessons,
  thing,
  ...asking
}: Asking & {
  /** The language they get it in meanwhile. */
  instead: string;
  language: Preview["languages"][number];
  lessons: number | null;
}) {
  const t = useExtracted();
  const nameOf = useLanguageName();
  const toNames = useNames();
  const name = nameOf(language);

  if (state === "onItsWay") {
    return (
      <Note icon={LanguagesIcon}>
        {t({
          description:
            "A course isn't ready yet in {language}, a language some people read. They get it once it is.",
          message:
            "Not ready in {language} yet. {count, plural, one {# person gets} other {# people get}} it once it is.",
          values: { count: people, language: name },
        })}
      </Note>
    );
  }

  const canWrite =
    cost?.kind === "company" &&
    lessons !== null &&
    thing.kind === "training" &&
    isValidLocale(language);

  return (
    <Note icon={LanguagesIcon}>
      <span className="flex flex-col items-start gap-2">
        {t({
          description:
            "Before giving a course that isn't written in {language}, which the people in {names} read. {instead} is the language they get it in. {names} is one name or more.",
          message:
            "{count, plural, one {{names} reads {language} and gets it in {instead} for now} other {{names} read {language} and get it in {instead} for now}}",
          values: {
            count: people,
            instead: nameOf(instead),
            language: name,
            names: toNames(names),
          },
        })}
        {canWrite && (
          <WriteLanguage
            {...asking}
            cost={cost}
            language={language}
            lessons={lessons}
            trainingId={thing.trainingId}
          />
        )}
      </span>
    </Note>
  );
}

export function GiveNotes({
  arriving,
  hasDate,
  preview,
  ...asking
}: Asking & {
  /** Whoever isn't in yet, and gets it as they come. */
  arriving: number;
  hasDate: boolean;
  preview: Preview | null;
}) {
  const t = useExtracted();
  const toNames = useNames();
  const nameOf = useLanguageName();
  const format = useFormatter();
  const formatDate = useFormatIsoDate();
  const waiting = preview?.starting.filter(({ hasIt }) => hasIt) ?? [];
  const missing = preview?.languages.filter(({ state }) => state !== "ready") ?? [];

  return (
    <ul className="text-muted-foreground flex flex-col gap-3 text-sm empty:hidden">
      {hasDate && (
        <Note icon={ClockIcon}>
          {t({
            description: "Under a date for a training: the law counts it as paid work.",
            message: "It has a date, so it’s done in work time",
          })}
        </Note>
      )}
      {preview && !preview.isReady && (
        <Note icon={PenLineIcon}>
          {t({
            description:
              "Under who gets a course: nobody can take it before its first lessons are written, which has just begun.",
            message: "Its first lessons are being written. People get it once they’re there.",
          })}
        </Note>
      )}
      {missing.map((language) => (
        <MissingLanguage
          key={language.language}
          {...asking}
          instead={preview?.mainLanguage ?? ""}
          language={language}
          lessons={preview?.lessonsToWrite ?? null}
        />
      ))}
      {preview?.mainLanguage && preview.otherLanguages.length > 0 && (
        <Note icon={LanguagesIcon}>
          {t({
            description:
              "Before giving a course that's only in {language}, when the company said some of its people read others. {others} is one language or more.",
            message: "In {language} for now. Some of your people read {others}.",
            values: {
              language: nameOf(preview.mainLanguage),
              others: format.list(preview.otherLanguages.map((code) => nameOf(code))),
            },
          })}
        </Note>
      )}
      {waiting.map(({ firstDay, id, name }) => (
        <Note icon={UserCheckIcon} key={id}>
          {t({
            description:
              "Somebody who hasn't started yet was given a course already. {day} is their first day, a date such as January 4.",
            message: "{name} gets it on {day} already",
            values: { day: formatDate(toIsoDay(firstDay), "sentence"), name },
          })}
        </Note>
      ))}
      {arriving > 0 && (
        <Note icon={DoorOpenIcon}>
          {t({
            description:
              "Under who gets a course, for people a company added who can't log in yet: its plan or their first day is still ahead.",
            message:
              "{count, plural, one {# person gets it once they’re in} other {# people get it once they’re in}}",
            values: { count: arriving },
          })}
        </Note>
      )}
      {preview && preview.whoHaveIt > 0 && (
        <Note icon={UserCheckIcon}>
          {t({
            description: "People who already took a course, or are taking it.",
            message:
              "{count, plural, one {# person has it already} other {# people have it already}}",
            values: { count: preview.whoHaveIt },
          })}
        </Note>
      )}
      {preview && <PracticeNote {...preview} />}
      {preview && preview.hears.without.length > 0 && (
        <Note icon={MailXIcon}>
          {t({
            description:
              "Under who gets a course, before it's given. {names} are the ones among them who haven't come in and have no email.",
            message:
              "{count, plural, one {{names} has no email here, and finds it once they come in with your link} other {{names} have no email here, and find it once they come in with your link}}",
            values: { count: preview.hears.without.length, names: toNames(preview.hears.without) },
          })}
        </Note>
      )}
    </ul>
  );
}
