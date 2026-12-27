"use client";

import { addTownSchoolsAction } from "@/lib/town-actions";
import { getInviteLeadersPath } from "@/lib/town-paths";
import { useChange } from "@/lib/use-change";
import { type TownChoices } from "@zoonk/core/schools/town/find-schools";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { MapPinIcon, SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SchoolChoiceRow, TickRow, canPick } from "./school-choice";
import { TypeSchool } from "./type-school";
import { useTownChoices } from "./use-town-choices";

function useSchoolCount() {
  const t = useExtracted();

  return (count: number) => t("{count, plural, one {# school} other {# schools}}", { count });
}

function Towns({ onPick, towns }: { onPick: (name: string) => void; towns: TownChoices["towns"] }) {
  const countSchools = useSchoolCount();

  return towns.map(({ count, name }) => (
    <ListRowButton key={name} onClick={() => onPick(name)}>
      <ListRowIcon>
        <MapPinIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing className="font-sans">{countSchools(count)}</ListRowTrailing>
    </ListRowButton>
  ));
}

/** The town's own public schools to tick, all at once if they like, or any other by its name. */
export function PickSchools({ first, townId }: { first: TownChoices; townId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const countSchools = useSchoolCount();

  const { change, pending } = useChange({
    notConfirmed: t("We’re still checking who answers for your town."),
  });

  const [typed, setTyped] = useState("");
  const [inTown, setInTown] = useState<string | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [names, setNames] = useState<readonly string[]>([]);
  const choices = useTownChoices({ asked: { inTown, typed }, first, townId });
  const free = choices.schools.filter((school) => canPick(school));
  const isAll = free.length > 0 && free.every(({ id }) => picked.has(id));
  const count = picked.size + names.length;

  const pick = (ids: readonly string[], isOn: boolean) =>
    setPicked((now) => {
      const next = new Set(now);

      for (const id of ids) {
        if (isOn) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }

      return next;
    });

  const add = () =>
    change(
      () =>
        addTownSchoolsAction({
          names: [...names],
          officialSchoolIds: [...picked],
          schoolId: townId,
        }),
      {
        onDone: ({ added, asked }) => {
          if (asked > 0) {
            showSuccessToast(
              t({
                description:
                  "After a town's office added schools: these ones were opened by somebody already, so each has to say yes.",
                message:
                  "{count, plural, one {We asked # school. It joins when it says yes.} other {We asked # schools. Each joins when it says yes.}}",
                values: { count: asked },
              }),
            );
          }

          router.push(added > 0 ? getInviteLeadersPath() : "/today");
        },
      },
    );

  return (
    <>
      <div className="flex flex-col gap-5">
        {choices.hasList && (
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              aria-label={t("Find a school or a town")}
              autoComplete="off"
              onChange={(event) => {
                setTyped(event.target.value);
                setInTown(null);
              }}
              placeholder={t("School or town")}
              spellCheck={false}
              type="search"
              value={typed}
            />
          </InputGroup>
        )}
        <StatusRegion className="sr-only">
          {typed && choices.schools.length > 0 && countSchools(choices.schools.length)}
        </StatusRegion>
        <ListGroup>
          <Towns
            onPick={(name) => {
              setInTown(name);
              setTyped(name);
            }}
            towns={choices.towns}
          />
          {choices.inTown !== null && free.length > 1 && (
            <TickRow
              isOn={isAll}
              onChange={(isOn) =>
                pick(
                  free.map(({ id }) => id),
                  isOn,
                )
              }
            >
              <ListRowContent>
                <ListRowTitle className="text-base font-semibold">{choices.inTown}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing className="font-sans">{countSchools(free.length)}</ListRowTrailing>
            </TickRow>
          )}
          {choices.schools.map((school) => (
            <SchoolChoiceRow
              isOn={picked.has(school.id)}
              key={school.id}
              onChange={(isOn) => pick([school.id], isOn)}
              school={school}
              withTown={choices.inTown === null}
            />
          ))}
          {names.map((name) => (
            <TickRow isOn key={name} onChange={() => setNames(names.filter((one) => one !== name))}>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
              </ListRowContent>
            </TickRow>
          ))}
        </ListGroup>
        {typed.trim() !== "" && choices.schools.length + choices.towns.length === 0 && (
          <p className="text-muted-foreground text-sm">{t("No school by that name")}</p>
        )}
        <TypeSchool
          isOpen={!choices.hasList}
          onAdd={(name) => setNames([...names.filter((one) => one !== name), name])}
        />
      </div>
      <BottomBar>
        <BottomBarActions>
          <Button busy={pending} disabled={count === 0} onClick={add} size="xl" type="button">
            {t("{count, plural, =0 {Add schools} one {Add # school} other {Add # schools}}", {
              count,
            })}
          </Button>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
