"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { PlaceFields, WorkSheet } from "@/components/company/fact-sheets";
import { useWorkQuestion, useWorkWords } from "@/components/company/work-words";
import { useChange } from "@/components/use-change";
import { changeCompanyAction } from "@/lib/actions/company-actions";
import { getRegionName, listRegions } from "@/lib/regions";
import { getLawsPath } from "@/lib/required-paths";
import { type Activity } from "@zoonk/core/requirements/requirement-contract";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { CHOICE_CHIP_CLASS, PICKED_CHIP_CLASS } from "@zoonk/learn/_components/choice-chips";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { cn } from "@zoonk/ui/lib/utils";
import { type LucideIcon, MapPinIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Place = Pick<CompanyFacts, "country" | "region">;

function toCode({ country, region }: Place): string {
  return [country, region].filter(Boolean).join("-");
}

function PickChip({
  children,
  icon: Icon,
  isPicked = true,
  onPress,
}: {
  children: React.ReactNode;
  icon?: LucideIcon;
  isPicked?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      className={cn(CHOICE_CHIP_CLASS, "press", isPicked && PICKED_CHIP_CLASS)}
      onClick={onPress}
      type="button"
    >
      {Icon && <Icon aria-hidden="true" className="text-muted-foreground size-4" />}
      {children}
    </button>
  );
}

/** Another place's list, and never a move of the company's own. */
function OtherPlace({
  company,
  facts,
  onClose,
  place: shown,
}: {
  company: string;
  facts: CompanyFacts;
  onClose: () => void;
  place: Place;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [place, setPlace] = useState(shown);

  return (
    <FactSheet
      disabled={listRegions(place.country).length > 0 && !getRegionName(place)}
      done={t("Show")}
      onClose={onClose}
      onDone={() => {
        onClose();
        router.push(getLawsPath(company, toCode(place) === toCode(facts) ? null : toCode(place)));
      }}
      title={t({
        description:
          "Title of a sheet that picks a country and a state, to see the laws on training there.",
        message: "Laws of which place?",
      })}
    >
      <PlaceFields onChange={setPlace} place={place} />
    </FactSheet>
  );
}

/** What decides the order of the list, changed right there. */
export function LawPicks({
  company,
  facts,
  place,
  placeName,
  shown,
}: {
  company: string;
  facts: CompanyFacts;
  place: Place;
  placeName: string;
  shown: readonly Activity[];
}) {
  const t = useExtracted();
  const words = useWorkWords();
  const question = useWorkQuestion();
  const { change, pending } = useChange();
  const [editing, setEditing] = useState<"place" | "work" | null>(null);
  const close = () => setEditing(null);
  const { work } = facts;

  return (
    <div className="flex flex-wrap gap-2">
      <PickChip icon={MapPinIcon} onPress={() => setEditing("place")}>
        {placeName}
      </PickChip>
      {work.map((one) => (
        <PickChip key={one} onPress={() => setEditing("work")}>
          {words[one]}
        </PickChip>
      ))}
      <PickChip icon={PlusIcon} isPicked={false} onPress={() => setEditing("work")}>
        {work.length > 0
          ? t({
              description:
                "A button. After the kinds of work a company ticked, such as shops and forklifts: ticks more.",
              message: "What else?",
            })
          : question}
      </PickChip>
      {editing === "place" && (
        <OtherPlace company={company} facts={facts} onClose={close} place={place} />
      )}
      {editing === "work" && (
        <WorkSheet
          busy={pending}
          facts={facts}
          onClose={close}
          onSave={(changed) =>
            change(() => changeCompanyAction(company, changed), { onReady: close })
          }
          shown={shown}
        />
      )}
    </div>
  );
}

/** The one question before the list, where each state has laws of its own. */
export function AskState({
  company,
  country,
  isElsewhere,
}: {
  company: string;
  country: string;
  isElsewhere: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [region, setRegion] = useState("");

  const label =
    country === "GB"
      ? t({
          description:
            "A question to a company in the United Kingdom, over the list of its four nations.",
          message: "Which nation do your people work in?",
        })
      : t({
          description:
            "A question to a company in a country whose states have laws of their own, such as the United States or Brazil, over the list of its states.",
          message: "Which state do your people work in?",
        });

  return (
    <form
      className="flex w-full max-w-sm flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (isElsewhere) {
          router.push(getLawsPath(company, toCode({ country, region })));
        } else {
          change(() => changeCompanyAction(company, { region }));
        }
      }}
    >
      <h2 className="text-lg font-semibold tracking-[-0.01em] text-balance">{label}</h2>
      <div className="flex gap-2">
        <NativeSelect
          aria-label={label}
          className="flex-1"
          onChange={(event) => setRegion(event.target.value)}
          value={region}
        >
          <NativeSelectOption value="">{t("Pick one")}</NativeSelectOption>
          {listRegions(country).map(({ code, name }) => (
            <NativeSelectOption key={code} value={code}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button busy={pending} disabled={region === ""} size="lg" type="submit">
          {t("Show")}
        </Button>
      </div>
    </form>
  );
}
