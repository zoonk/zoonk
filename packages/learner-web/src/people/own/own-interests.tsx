"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { INTEREST_ICONS } from "@zoonk/ui/patterns/person-page/interests";
import { PersonRowWords } from "@zoonk/ui/patterns/person-page/rows";
import { HeartIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AddRow, AddTile, OnYourPage, ROW_BUTTON_CLASS } from "./own-list";
import { useOwnPage } from "./own-page-context";
import { addInterestSheet, interestSheet } from "./own-sheets";
import { RowSwitch } from "./row-switch";

type Interest = OwnPage["interests"][number];

function OwnInterest({ interest, onOpen }: { interest: Interest; onOpen: () => void }) {
  const { id, isShown, line, title, verb } = interest;
  const Icon = INTEREST_ICONS[verb];

  return (
    <div className="flex items-center gap-3">
      <button {...interestSheet.opener} className={ROW_BUTTON_CLASS} onClick={onOpen} type="button">
        <span className="text-muted-foreground flex w-5 shrink-0 justify-center">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <PersonRowWords isMuted={!isShown} title={title} />
        {line && (
          <span className="text-muted-foreground max-w-2/5 truncate text-right text-xs">
            {line}
          </span>
        )}
      </button>
      <RowSwitch id={id} isShown={isShown} label={title} section="interests" />
    </div>
  );
}

export function OwnInterests() {
  const t = useExtracted();
  const { page } = useOwnPage();
  const [isAdding, setIsAdding] = useState(false);
  const [edited, setEdited] = useState<Interest | null>(null);
  addInterestSheet.useLoadAfterPage();
  interestSheet.useLoadAfterPage({ enabled: page.interests.length > 0 });

  const addInterest = t({
    description: "Adds something somebody likes to their page.",
    message: "Add an interest",
  });

  return (
    <>
      {page.interests.length > 0 ? (
        <div className="max-w-form flex w-full flex-col">
          <OnYourPage />
          <ListGroup>
            {page.interests.map((interest) => (
              <OwnInterest
                interest={interest}
                key={interest.id}
                onOpen={() => setEdited(interest)}
              />
            ))}
            <AddRow {...addInterestSheet.opener} onClick={() => setIsAdding(true)}>
              {addInterest}
            </AddRow>
          </ListGroup>
        </div>
      ) : (
        <div className="max-w-form w-full">
          <AddTile
            {...addInterestSheet.opener}
            icon={HeartIcon}
            onClick={() => setIsAdding(true)}
            title={addInterest}
          />
        </div>
      )}
      {isAdding && <addInterestSheet.Sheet onClose={() => setIsAdding(false)} />}
      {edited && (
        <interestSheet.Sheet interest={edited} key={edited.id} onClose={() => setEdited(null)} />
      )}
    </>
  );
}
