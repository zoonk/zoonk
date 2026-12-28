"use client";

import { type SkillTestOptions } from "@zoonk/core/skill-tests/skill-test-contract";
import { useLayoutEffect, useState } from "react";
import { OwnSkillSheet } from "../../skill-test/own-skill-sheet";
import { useCloseTo } from "../use-close-to";
import { useOwnPage } from "./own-page-context";
import { editSkillSheet } from "./own-sheets";

/** A skill of one's own at its own address, over the list it's on: its test first, until it has one. */
export function OwnSkill({ skillId, tests }: { skillId: string; tests: SkillTestOptions | null }) {
  const { home, page } = useOwnPage();
  const { close, isOpen } = useCloseTo(`${home}/skills`);
  const [isEditing, setIsEditing] = useState(false);
  useLayoutEffect(() => () => setIsEditing(false), []);
  editSkillSheet.useLoadAfterPage();
  const skill = page.skills.find(({ id }) => id === skillId);

  if (!isOpen || !skill) {
    return null;
  }

  const hasNoTest = !skill.isTyped && (tests?.options.length ?? 0) === 0;

  return isEditing || skill.test || hasNoTest ? (
    <editSkillSheet.Sheet onClose={close} skill={skill} />
  ) : (
    <OwnSkillSheet onClose={close} onEdit={() => setIsEditing(true)} skill={skill} tests={tests} />
  );
}
