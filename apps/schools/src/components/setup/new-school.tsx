"use client";

import { openSchoolAction } from "@/lib/setup-actions";
import { getSetupPath } from "@/lib/setup-paths";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useState, useTransition } from "react";
import { CountryStep } from "./country-step";
import { ReadyStep } from "./ready-step";
import { SearchStep } from "./search-step";
import { TakenStep } from "./taken-step";
import { NameStep, TownStep } from "./text-step";

/** What someone chose. It's in the address while they sign in, so they come back to it. */
export type ChosenSchool =
  | { from: "alone"; name: string; place: string }
  | { from: "list"; id: string; name: string; town: string | null }
  | { from: "typed"; isUniversity: boolean; name: string; place: string; town: string };

type Step =
  | { at: "name"; isUniversity: boolean; name: string }
  | { at: "ready"; chosen: ChosenSchool }
  | { at: "search"; name: string }
  | {
      at: "taken";
      canOpenApart: boolean;
      chosen: ChosenSchool;
      isEmpty: boolean;
      name: string;
      schoolId: string;
    }
  | { at: "country"; alone: boolean; isUniversity: boolean; name: string }
  | { at: "town"; isUniversity: boolean; name: string; place: string };

function toInput(chosen: ChosenSchool, { apart, key }: { apart: boolean; key: string }) {
  const shared = { key, timeZone: getLocalTimeZone() };

  if (chosen.from === "list") {
    return { ...shared, apart, from: "list", officialSchoolId: chosen.id } as const;
  }

  return chosen.from === "alone"
    ? ({ ...shared, from: "alone", name: chosen.name, place: chosen.place } as const)
    : ({
        ...shared,
        from: "typed",
        isUniversity: chosen.isUniversity,
        name: chosen.name,
        place: chosen.place,
        town: chosen.town,
      } as const);
}

export function NewSchool({
  chosen: first,
  name,
  signedIn,
}: {
  chosen: ChosenSchool | null;
  name: string;
  signedIn: boolean;
}) {
  const router = useRouter();
  const onFailed = useChangeSaveFailed();

  const [step, setStep] = useState<Step>(
    first ? { at: "ready", chosen: first } : { at: "search", name },
  );

  const [key, setKey] = useState(() => crypto.randomUUID());
  const [opening, startTransition] = useTransition();

  function open(chosen: ChosenSchool, { apart = false } = {}) {
    if (!signedIn) {
      setStep({ at: "ready", chosen });
      return;
    }

    startTransition(async () => {
      const { data } = await safeAsync(() => openSchoolAction(toInput(chosen, { apart, key })));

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

  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The search is where everyone starts, so it's the default.
  switch (step.at) {
    case "name":
      return (
        <NameStep
          name={step.name}
          onBack={() => setStep({ at: "search", name: step.name })}
          onNext={(typed) =>
            setStep({ alone: false, at: "country", isUniversity: step.isUniversity, name: typed })
          }
        />
      );
    case "ready":
      return <ReadyStep chosen={step.chosen} onOpen={open} opening={opening} signedIn={signedIn} />;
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
    case "country":
      return (
        <CountryStep
          onBack={() =>
            setStep(
              step.alone
                ? { at: "search", name: "" }
                : { at: "name", isUniversity: step.isUniversity, name: step.name },
            )
          }
          onPick={(place) => {
            if (step.alone) {
              open({ from: "alone", name: step.name, place });
            } else {
              setStep({ at: "town", isUniversity: step.isUniversity, name: step.name, place });
            }
          }}
          opening={opening}
        />
      );
    case "town":
      return (
        <TownStep
          onBack={() =>
            setStep({
              alone: false,
              at: "country",
              isUniversity: step.isUniversity,
              name: step.name,
            })
          }
          onNext={(town) =>
            open({
              from: "typed",
              isUniversity: step.isUniversity,
              name: step.name,
              place: step.place,
              town,
            })
          }
          opening={opening}
        />
      );
    default:
      return (
        <SearchStep
          name={step.name}
          onAlone={(own) => setStep({ alone: true, at: "country", isUniversity: false, name: own })}
          onMissing={(typed, isUniversity) => setStep({ at: "name", isUniversity, name: typed })}
          onPick={open}
          opening={opening}
        />
      );
  }
}
