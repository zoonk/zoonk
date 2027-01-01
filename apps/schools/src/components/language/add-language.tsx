"use client";

import { Door, Doors } from "@/components/look/doors";
import { getClassPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { getLanguageFlagCode } from "@zoonk/utils/language-flags";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { giveLanguageAction } from "./actions";
import { type LanguageOptions } from "./language-options";

const FIRST = ["es", "en", "fr", "de", "it", "pt"];

export function AddLanguage({
  classId,
  languages,
  language,
}: {
  classId: string;
  languages: LanguageOptions;
  language?: string;
}) {
  const t = useExtracted();
  const path = `/classes/${classId}/language`;
  const chosen = languages.find(({ code }) => code === language);

  if (chosen) {
    return <StartingPoint classId={classId} targetLanguage={chosen.code} />;
  }

  const all = language === "all";

  const shown = all
    ? languages
    : FIRST.flatMap((code) => languages.filter((one) => one.code === code));

  const title = t("What are they learning?");

  const back = all
    ? { href: path, label: title }
    : { href: getClassPath(classId), label: t("Class") };

  return (
    <PlaceChildPage back={back} title={all ? t("Another language") : title}>
      <Doors>
        {shown.map(({ code, name }) => {
          const open = { href: `${path}?language=${code}` };

          return getLanguageFlagCode(code) ? (
            <Door
              key={code}
              art={<LanguageFlag className="w-[40cqw]" language={code} />}
              open={open}
              title={name}
            />
          ) : (
            <Door key={code} kind="talk" open={open} title={name} />
          );
        })}
        {!all && (
          <Door
            kind="unknown"
            title={t("Another language")}
            open={{ href: `${path}?language=all` }}
          />
        )}
      </Doors>
    </PlaceChildPage>
  );
}

function StartingPoint({ classId, targetLanguage }: { classId: string; targetLanguage: string }) {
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

    change(() => giveLanguageAction({ classId, start, targetLanguage }), {
      onDone: () => {
        router.push(getClassPath(classId));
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
