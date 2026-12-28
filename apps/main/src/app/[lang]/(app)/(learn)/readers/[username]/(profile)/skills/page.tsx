import { openPersonTab } from "@/lib/people/read-person";
import { readProfile } from "@/lib/people/read-profile";
import { Suspense } from "react";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]/skills">;

/** Its list is the layout's; what's left is sending on whoever asked for a tab that isn't there. */
async function OpenSkills({ params }: Pick<Props, "params">) {
  const { lang, username } = await params;
  const profile = await readProfile(username);

  if (profile.kind === "person") {
    openPersonTab({ asked: "skills", language: lang, person: profile.person });
  }

  return null;
}

export default function ReaderSkillsPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <OpenSkills params={params} />
    </Suspense>
  );
}
