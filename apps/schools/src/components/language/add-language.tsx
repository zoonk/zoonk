"use client";

import { Door, Doors } from "@/components/look/doors";
import { getClassPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type seeLanguageChoice } from "@zoonk/core/schools/language/language-choice";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { LanguageFlag, hasLanguageFlag } from "@zoonk/ui/components/language-flag";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { giveLanguageAction } from "./actions";
import { type LanguageOptions } from "./language-options";
import { type ReaderOptions, listReaders } from "./list-readers";

const FIRST = ["es", "en", "fr", "de", "it", "pt"];

function LanguageDoors({
  children,
  languages,
  toHref,
}: {
  children?: React.ReactNode;
  languages: readonly { code: string; name: string }[];
  toHref: (code: string) => string;
}) {
  return (
    <Doors>
      {languages.map(({ code, name }) => {
        const open = { href: toHref(code) };

        return hasLanguageFlag(code) ? (
          <Door
            key={code}
            art={<LanguageFlag className="w-[86cqw]" language={code} />}
            open={open}
            title={name}
          />
        ) : (
          <Door key={code} kind="talk" open={open} title={name} />
        );
      })}
      {children}
    </Doors>
  );
}

export function AddLanguage({
  choice: { mayLearn, readers, teaches },
  classId,
  languages,
  language,
  reads,
}: {
  choice: z.output<typeof seeLanguageChoice.output>;
  classId: string;
  languages: LanguageOptions;
  language?: string;
  /** What they read at home, asked where they learn the language their school teaches in. */
  reads?: string;
}) {
  const t = useExtracted();
  const path = `/classes/${classId}/language`;
  const toClass = { href: getClassPath(classId), label: t("Class") };
  const chosen = languages.find(({ code }) => code === language);

  if (!mayLearn) {
    return (
      <PlaceChildPage back={toClass} title={t("Language lessons are for 11 and older")}>
        {null}
      </PlaceChildPage>
    );
  }

  if (chosen) {
    const isOwn = chosen.code === teaches;
    const options = listReaders({ languages, readers, target: chosen.code });
    const reader = options.find(({ code }) => code === reads);

    return isOwn && !reader ? (
      <PlaceChildPage
        back={{ href: path, label: t("What are they learning?") }}
        title={t("What do they read at home?")}
      >
        <LanguageDoors
          languages={options}
          toHref={(code) => `${path}?language=${chosen.code}&reads=${code}`}
        />
      </PlaceChildPage>
    ) : (
      <StartingPoint
        classId={classId}
        reads={isOwn ? reader?.code : undefined}
        targetLanguage={chosen.code}
      />
    );
  }

  const all = language === "all";

  const shown = all
    ? languages
    : FIRST.flatMap((code) => languages.filter((one) => one.code === code));

  const title = t("What are they learning?");

  const back = all ? { href: path, label: title } : toClass;

  return (
    <PlaceChildPage back={back} title={all ? t("Another language") : title}>
      <LanguageDoors languages={shown} toHref={(code) => `${path}?language=${code}`}>
        {!all && (
          <Door
            kind="unknown"
            title={t("Another language")}
            open={{ href: `${path}?language=all` }}
          />
        )}
      </LanguageDoors>
    </PlaceChildPage>
  );
}

function StartingPoint({
  classId,
  reads,
  targetLanguage,
}: {
  classId: string;
  reads?: ReaderOptions[number]["code"];
  targetLanguage: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const userLanguage = useAppLocale();
  const { change, pending } = useChange();
  const language = getLanguageNameInSentence({ targetLanguage, userLanguage });
  const path = `/classes/${classId}/language`;

  function give(start: "first" | "check") {
    if (pending) {
      return;
    }

    change(() => giveLanguageAction({ classId, reads, start, targetLanguage }), {
      onDone: ({ classSubjectId }) => {
        router.push(getClassPath(classId, classSubjectId));
        router.refresh();
      },
    });
  }

  return (
    <PlaceChildPage
      back={{
        href: FIRST.includes(targetLanguage) ? path : `${path}?language=all`,
        label: t("What are they learning?"),
      }}
      title={t("Have they learned {language} before?", { language })}
    >
      <Doors aria-busy={pending}>
        <Door kind="lesson" title={t("No, it’s new")} open={{ onClick: () => give("first") }} />
        <Door kind="practice" title={t("Yes, some of it")} open={{ onClick: () => give("check") }}>
          {t("A short check finds where each student starts.")}
        </Door>
      </Doors>
    </PlaceChildPage>
  );
}
