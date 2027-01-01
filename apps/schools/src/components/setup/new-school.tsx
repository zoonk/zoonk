"use client";

import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { openSchoolAction } from "@/lib/setup-actions";
import { getSetupPath } from "@/lib/setup-paths";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { WhomStep } from "./alone/whom-step";
import { type ChosenSchool } from "./chosen-school";
import { KindStep, type SchoolKind } from "./kind-step";
import { NameStep } from "./name-step";
import { keepPending, takePending } from "./pending-school";
import { ReadyStep } from "./ready-step";
import { TakenStep } from "./taken-step";
import { TownStep } from "./town-step";
import { type FoundSchool } from "./use-official-schools";

type Step =
  | { at: "kind" | "name" | "whom" }
  | { at: "ready"; chosen: ChosenSchool }
  | {
      at: "taken";
      canOpenApart: boolean;
      chosen: ChosenSchool;
      isEmpty: boolean;
      name: string;
      schoolId: string;
    }
  | { at: "town"; isUniversity: boolean };

function toInput(chosen: ChosenSchool, { apart, key }: { apart: boolean; key: string }) {
  const shared = { key, timeZone: getLocalTimeZone() };

  if (chosen.from === "list") {
    return { ...shared, apart, from: "list", officialSchoolId: chosen.id } as const;
  }

  return { ...chosen, ...shared };
}

function toQuery(chosen: ChosenSchool): Record<string, string> {
  const { from, name } = chosen;

  if (from === "list") {
    return { name, school: chosen.id, ...(chosen.town && { town: chosen.town }) };
  }

  return {
    name,
    place: chosen.place,
    ...(from === "typed" && { town: chosen.town }),
    ...(chosen.isUniversity && { university: "1" }),
  };
}

function findFirstStep({
  chosen,
  found,
  name,
}: {
  chosen: ChosenSchool | null;
  found: FoundSchool[];
  name: string;
}): Step {
  if (chosen) {
    return { at: "ready", chosen };
  }

  // They typed it on the page before this one, so it's asked again only when the list may have it.
  return { at: name && found.length === 0 ? "kind" : "name" };
}

export function NewSchool({
  chosen: first,
  country: here,
  found,
  name: typed,
  signedIn,
}: {
  chosen: ChosenSchool | null;
  /** Where they are now. */
  country: string;
  /** What the country's official list has for `name`. */
  found: FoundSchool[];
  name: string;
  signedIn: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();

  const [step, setStep] = useState<Step>(() =>
    findFirstStep({ chosen: first, found, name: typed }),
  );

  const [name, setName] = useState(typed);
  const [country, setCountry] = useState(here);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [opening, startTransition] = useTransition();

  function open(chosen: ChosenSchool, { apart = false, key: pressed = key } = {}) {
    startTransition(async () => {
      if (!signedIn) {
        keepPending({ chosen, key: pressed });

        // The sign-in pages are another app's.
        globalThis.location.assign(
          getLoginPath({ locale, next: { pathname: NEW_SCHOOL_PATH, query: toQuery(chosen) } }),
        );

        return;
      }

      const { data } = await safeAsync(() =>
        openSchoolAction(toInput(chosen, { apart, key: pressed })),
      );

      if (data?.status === "opened") {
        router.push(getSetupPath(data.schoolId, chosen.from === "alone" ? "people" : undefined));
      } else if (data?.status === "taken") {
        const { canOpenApart, isEmpty, name: taken, schoolId } = data;
        // Their own school is another one, so it isn't the same press again.
        setKey(crypto.randomUUID());
        setStep({ at: "taken", canOpenApart, chosen, isEmpty, name: taken, schoolId });
      } else {
        onFailed();
      }
    });
  }

  const goOn = useEffectEvent(() => {
    const pressed = first && signedIn ? takePending(first) : null;

    if (first && pressed) {
      setKey(pressed);
      open(first, { key: pressed });
    }
  });

  // oxlint-disable-next-line react/set-state-in-effect, zoonk/no-effect-navigation -- Their press came before the login, and this tab remembers it once: a reload or an address alone opens nothing.
  useEffect(() => goOn(), []);

  function pickKind(kind: SchoolKind) {
    setStep(
      kind === "alone" ? { at: "whom" } : { at: "town", isUniversity: kind === "university" },
    );
  }

  const openAlone = (isUniversity: boolean) =>
    open({
      from: "alone",
      isUniversity,
      name: t({
        description:
          "The name a teacher alone starts with in place of a school's. They can change it.",
        message: "My classes",
      }),
      place: country,
    });

  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The name is where everyone starts, so it's the default.
  switch (step.at) {
    case "kind":
      return <KindStep onBack={() => setStep({ at: "name" })} onPick={pickKind} />;
    case "ready":
      return <ReadyStep chosen={step.chosen} onOpen={open} opening={opening} />;
    case "taken":
      return (
        <TakenStep
          canOpenApart={step.canOpenApart}
          isEmpty={step.isEmpty}
          name={step.name}
          onOpenApart={() => open(step.chosen, { apart: true })}
          opening={opening}
          schoolId={step.schoolId}
        />
      );
    case "whom":
      return (
        <WhomStep onBack={() => setStep({ at: "kind" })} onPick={openAlone} opening={opening} />
      );
    case "town":
      return (
        <TownStep
          country={country}
          onBack={() => setStep({ at: "kind" })}
          onCountry={setCountry}
          onNext={(town) =>
            open({ from: "typed", isUniversity: step.isUniversity, name, place: country, town })
          }
          opening={opening}
        />
      );
    default:
      return (
        <NameStep
          country={country}
          found={country === here ? found : null}
          foundFor={typed}
          name={name}
          onCountry={setCountry}
          onNext={(next) => {
            setName(next);
            setStep({ at: "kind" });
          }}
          onPick={open}
          opening={opening}
        />
      );
  }
}
