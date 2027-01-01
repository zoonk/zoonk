"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { PlaceFields } from "@/components/company/fact-sheets";
import { useWorkQuestion, useWorkWords } from "@/components/company/work-words";
import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { changeCompanyAction } from "@/lib/actions/company-actions";
import { getRegionName, listRegions } from "@/lib/regions";
import { getLawsPath } from "@/lib/required-paths";
import { type Activity } from "@zoonk/core/requirements/requirement-contract";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { cn } from "@zoonk/ui/lib/utils";
import { MapPinIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { startTransition, useOptimistic, useState } from "react";
import { WORK_STICKERS } from "./work-stickers";

type Place = Pick<CompanyFacts, "country" | "region">;

function toCode({ country, region }: Place): string {
  return [country, region].filter(Boolean).join("-");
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

/** Before any is picked: with the one that shows the rest, a whole row on a laptop. */
const FIRST_KINDS = 7;

const TILE_CLASS =
  "bg-muted/70 hover:bg-muted focus-visible:ring-ring/50 press focus-visible:ring-inset flex w-26 shrink-0 flex-col items-center justify-start gap-2 rounded-xl px-2 py-4 text-center text-sm font-medium outline-none focus-visible:ring-[3px] sm:w-auto sm:shrink";

const PICTURE_SIZE = 56;

function KindTile({
  isMore,
  isPicked,
  kind,
  onPress,
}: {
  /** Past the first ones, which a phone's row scrolls to and a wider screen keeps folded. */
  isMore: boolean;
  isPicked: boolean;
  kind: Activity;
  onPress: () => void;
}) {
  const words = useWorkWords();

  return (
    <button
      aria-pressed={isPicked}
      className={cn(
        TILE_CLASS,
        isPicked && "bg-muted ring-foreground forced-fill ring-2 ring-inset",
        isMore && "sm:hidden",
      )}
      onClick={onPress}
      type="button"
    >
      <LessonPicture
        className="text-muted-foreground size-14"
        picture={getSticker(WORK_STICKERS[kind])}
        size={PICTURE_SIZE}
      />
      <span className="narrow-words max-w-full leading-tight">{words[kind]}</span>
    </button>
  );
}

/** What the company's people do, which decides what's on the list. Each press is saved. */
export function WorkKinds({
  company,
  kinds,
  work: saved,
}: {
  company: string;
  kinds: readonly Activity[];
  work: readonly Activity[];
}) {
  const t = useExtracted();
  const question = useWorkQuestion();
  const { change } = useChange();
  const [work, pick] = useOptimistic(saved);
  const [isOpen, setIsOpen] = useState(false);

  // As they were when the page opened, so nothing moves under a thumb.
  const pickedFirst = useFirstValue(saved);

  const picked = kinds.filter((kind) => pickedFirst.includes(kind));
  const ordered = [...picked, ...kinds.filter((kind) => !pickedFirst.includes(kind))];

  // Once it's said, the others are only for whoever asks: on a phone's row too.
  const isSaid = picked.length > 0;
  const shown = isOpen || !isSaid ? ordered : picked;

  const toggle = (activity: Activity) => {
    const next = work.includes(activity)
      ? work.filter((one) => one !== activity)
      : [...work, activity];

    startTransition(() => {
      pick(next);
      change(() => changeCompanyAction(company, { work: next }));
    });
  };

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{question}</legend>
      <div className="-mx-(--page-gutter) flex gap-3 overflow-x-auto px-(--page-gutter) sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] sm:overflow-visible sm:px-0">
        {shown.map((kind, index) => (
          <KindTile
            isMore={!isOpen && !isSaid && index >= FIRST_KINDS}
            isPicked={work.includes(kind)}
            key={kind}
            kind={kind}
            onPress={() => toggle(kind)}
          />
        ))}
        {!isOpen && ordered.length > (isSaid ? picked.length : FIRST_KINDS) && (
          <button
            className={cn(
              TILE_CLASS,
              "text-muted-foreground border-input justify-center border border-dashed bg-transparent",
              !isSaid && "hidden sm:flex",
            )}
            onClick={() => setIsOpen(true)}
            type="button"
          >
            <PlusIcon aria-hidden="true" className="size-6" />
            {t({
              description: "A button after a few kinds of work, such as shops: shows the others.",
              message: "More kinds",
            })}
          </button>
        )}
      </div>
    </fieldset>
  );
}

/** Where the list is for. Another place is only looked at: the company doesn't move. */
export function LawsPlace({
  company,
  facts,
  place,
  placeName,
}: {
  company: string;
  facts: CompanyFacts;
  place: Place;
  placeName: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <PageSectionHeader>
      <PageSectionTitle className="text-base">
        {t({
          description:
            "Title over the trainings the laws of a place ask for. {place} is a country or a state, such as Brazil or New York.",
          message: "In {place}",
          values: { place: placeName },
        })}
      </PageSectionTitle>
      <Button edge="end" onClick={() => setIsOpen(true)} size="sm" variant="ghost">
        <MapPinIcon aria-hidden="true" data-icon="inline-start" />
        {t({
          description: "A button. Shows the laws on training of another state or country.",
          message: "Another place",
        })}
      </Button>
      {isOpen && (
        <OtherPlace
          company={company}
          facts={facts}
          onClose={() => setIsOpen(false)}
          place={place}
        />
      )}
    </PageSectionHeader>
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
      onSubmit={(event) => {
        event.preventDefault();

        if (isElsewhere) {
          router.push(getLawsPath(company, toCode({ country, region })));
        } else {
          change(() => changeCompanyAction(company, { region }));
        }
      }}
    >
      <SettleCard
        picture={<MapPinIcon aria-hidden="true" className="size-6 shrink-0" />}
        title={label}
      >
        <NativeSelect
          aria-label={label}
          className="min-w-40 flex-1"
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
        <EnterButton busy={pending} disabled={region === ""} size="lg" type="submit">
          {t("Show")}
        </EnterButton>
      </SettleCard>
    </form>
  );
}
