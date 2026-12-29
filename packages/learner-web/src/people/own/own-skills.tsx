"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { SkillWords } from "@zoonk/ui/patterns/person-page/skill-row";
import { HammerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PersonLink } from "../person-link";
import { useSkillDetail, useSkillName } from "../use-skill-words";
import { AddRow, AddTile, OnYourPage, ROW_BUTTON_CLASS } from "./own-list";
import { useOwnPage } from "./own-page-context";
import { addSkillSheet } from "./own-sheets";
import { RowSwitch } from "./row-switch";

export function OwnSkills() {
  const t = useExtracted();
  const { home, page } = useOwnPage();
  const getDetail = useSkillDetail();
  const getName = useSkillName();
  const [isAdding, setIsAdding] = useState(false);
  addSkillSheet.useLoadAfterPage();

  const addSkill = t({ description: "Adds something somebody can do.", message: "Add a skill" });

  return (
    <div className="max-w-form flex w-full flex-col">
      {page.skills.length > 0 ? (
        <>
          <OnYourPage />
          <ListGroup>
            {page.skills.map((skill) => (
              <div className="flex items-center gap-3" key={skill.id}>
                <PersonLink className={ROW_BUTTON_CLASS} href={`${home}/skills/${skill.id}`}>
                  <SkillWords
                    detail={getDetail(skill)}
                    hasMarks
                    isMuted={!skill.isShown}
                    isTested={skill.test !== null}
                    name={getName(skill)}
                  />
                </PersonLink>
                <RowSwitch
                  id={skill.id}
                  isShown={skill.isShown}
                  label={getName(skill)}
                  section="skills"
                />
              </div>
            ))}
            <AddRow {...addSkillSheet.opener} onClick={() => setIsAdding(true)}>
              {addSkill}
            </AddRow>
          </ListGroup>
        </>
      ) : (
        <AddTile
          {...addSkillSheet.opener}
          icon={HammerIcon}
          onClick={() => setIsAdding(true)}
          title={addSkill}
        />
      )}
      {isAdding && <addSkillSheet.Sheet onClose={() => setIsAdding(false)} />}
    </div>
  );
}
