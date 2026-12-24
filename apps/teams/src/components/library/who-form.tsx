"use client";

import { useChange } from "@/components/use-change";
import { changeWhoLearnsAloneAction } from "@/lib/actions/library-actions";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useWhoTitle, useWhoWords } from "./who-words";

type Who = "everyone" | "nobody" | "someGroups";
type Group = { hasOwnCourses: boolean; id: string; name: string };

const CHOICES = ["everyone", "someGroups", "nobody"] as const satisfies readonly Who[];

function WhoChoice({ children, choice }: { children: string; choice: Who }) {
  return (
    <RadioGroupOption>
      <ListRow className="cursor-pointer items-center">
        <RadioGroupItem value={choice} />
        <ListRowContent>
          <ListRowTitle>{children}</ListRowTitle>
        </ListRowContent>
      </ListRow>
    </RadioGroupOption>
  );
}

function TeamChoice({
  isPicked,
  name,
  onPick,
}: {
  isPicked: boolean;
  name: string;
  onPick: (isPicked: boolean) => void;
}) {
  const id = useId();

  return (
    <ListRow className="items-center">
      <Checkbox checked={isPicked} id={id} onCheckedChange={onPick} />
      <ListRowContent>
        <label className="cursor-pointer" htmlFor={id}>
          <ListRowTitle>{name}</ListRowTitle>
        </label>
      </ListRowContent>
    </ListRow>
  );
}

/** Each press saves. "Some teams" waits for the first team, since none of them is nobody. */
export function WhoForm({
  company,
  groups,
  who: saved,
}: {
  company: string;
  groups: readonly Group[];
  who: Who;
}) {
  const t = useExtracted();
  const title = useWhoTitle();
  const words = useWhoWords();
  const { change } = useChange();
  const [who, setWho] = useState(saved);

  const [picked, setPicked] = useState<readonly string[]>(
    groups.filter(({ hasOwnCourses }) => hasOwnCourses).map((group) => group.id),
  );

  const save = (next: Who, groupIds: readonly string[]) => {
    if (next === "someGroups" && groupIds.length === 0) {
      return;
    }

    change(() => changeWhoLearnsAloneAction(company, { groupIds: [...groupIds], who: next }));
  };

  const choices = groups.length > 0 ? CHOICES : CHOICES.filter((choice) => choice !== "someGroups");

  return (
    <>
      <RadioGroup
        aria-label={title}
        className="gap-0"
        onValueChange={(value) => {
          const next = CHOICES.find((choice) => choice === value);

          if (next) {
            setWho(next);
            save(next, picked);
          }
        }}
        value={who}
      >
        <ListGroup>
          {choices.map((choice) => (
            <WhoChoice choice={choice} key={choice}>
              {words[choice]}
            </WhoChoice>
          ))}
        </ListGroup>
      </RadioGroup>
      {who === "someGroups" && (
        <PageSection>
          <PageSectionTitle>{t("Which teams")}</PageSectionTitle>
          <ListGroup>
            {groups.map((group) => (
              <TeamChoice
                isPicked={picked.includes(group.id)}
                key={group.id}
                name={group.name}
                onPick={(isPicked) => {
                  const next = isPicked
                    ? [...picked, group.id]
                    : picked.filter((other) => other !== group.id);

                  setPicked(next);
                  save(who, next);
                }}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
