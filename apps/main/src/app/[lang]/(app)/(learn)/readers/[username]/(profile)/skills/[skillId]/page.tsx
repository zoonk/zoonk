import { readProfile } from "@/lib/people/read-profile";
import { getPublicSkill } from "@zoonk/core/people/public/get-public-person";
import { listSkillTests } from "@zoonk/core/skill-tests/levels";
import { skillTestQuerySchema } from "@zoonk/core/skill-tests/skill-test-contract";
import { OwnSkill } from "@zoonk/learner-web/people/own/own-skill";
import { getPersonHref } from "@zoonk/learner-web/people/person-href";
import { SkillSheet } from "@zoonk/learner-web/people/skill-sheet";
import { Suspense } from "react";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]/skills/[skillId]">;

async function ReaderSkill({ params }: Pick<Props, "params">) {
  const { lang: language, skillId, username } = await params;
  const profile = await readProfile(username);

  if (profile.kind === "own") {
    const query = skillTestQuerySchema.safeParse({ language, skillId });
    const tests = query.success ? await listSkillTests(query.data) : null;
    return <OwnSkill key={skillId} skillId={skillId} tests={tests} />;
  }

  const skill = profile.kind === "person" ? await getPublicSkill({ skillId, username }) : null;
  const home = getPersonHref(username);
  return skill && <SkillSheet home={home} list={`${home}/skills`} skill={skill} />;
}

export default function ReaderSkillPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ReaderSkill params={params} />
    </Suspense>
  );
}
