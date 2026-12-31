import { getPersonSkillStaticParams } from "@/data/catalog/catalog-static-params";
import { getPersonMetadata } from "@/lib/people/person-metadata";
import { readPerson } from "@/lib/people/read-person";
import { getPublicSkill } from "@zoonk/core/people/public/get-public-person";
import { getPersonHref } from "@zoonk/learner-web/people/person-href";
import { SkillSheet } from "@zoonk/learner-web/people/skill-sheet";
import { getLanguageName } from "@zoonk/utils/languages";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/people/[username]/skills/[skillId]">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getPersonSkillStaticParams();
}

async function readSkill(params: Props["params"]) {
  const { skillId, username } = await params;
  return getPublicSkill({ skillId, username });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ language, person }, skill] = await Promise.all([readPerson(params), readSkill(params)]);
  const target = skill?.targetLanguage;

  return getPersonMetadata({
    isPart: true,
    path: "/skills",
    person: skill && person,
    title:
      skill?.name ??
      (target ? getLanguageName({ targetLanguage: target, userLanguage: language }) : undefined),
  });
}

export default async function PersonSkillPage({ params }: Props) {
  const [{ person }, skill] = await Promise.all([readPerson(params), readSkill(params)]);

  if (!person || !skill) {
    return null;
  }

  const home = getPersonHref(person.username);
  return <SkillSheet home={home} list={`${home}/skills`} skill={skill} />;
}
