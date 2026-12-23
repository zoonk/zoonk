import { getExtracted } from "next-intl/server";

/**
 * What a school agrees to. Its version is `AGREEMENT_VERSION` in core: change it with these words, and never
 * promise here what the app doesn't do. The parts follow what the European Union and the student privacy
 * agreements of the United States ask one to say.
 */
export async function AgreementWords() {
  const t = await getExtracted();

  const parts = [
    {
      title: t("They stay your school’s"),
      words: t(
        "We keep your students’ records only to run Zoonk for Schools for you, and do only what your school asks with them.",
      ),
    },
    {
      title: t("What we keep"),
      words: t(
        "What your school adds: names, birth dates, families and how to reach them, attendance, work and marks. Health and support notes only if you write them.",
      ),
    },
    {
      title: t("Never sold, never for ads, never to train AI"),
      words: t("Not even without names. This doesn’t change after you leave."),
    },
    {
      title: t("Who can see them"),
      words: t(
        "Only the people your school gives a role to. On our side, only who needs to fix something you asked about. Everyone keeps them private.",
      ),
    },
    {
      title: t("Who helps us"),
      words: t(
        "The companies that run our servers hold the records for us and may use them for nothing else. We tell you before we add another one, and you can say no.",
      ),
    },
    {
      title: t("How we protect them"),
      words: t(
        "Each school’s records are kept apart, and scrambled on their way and where they’re stored. If something goes wrong with yours, we tell you as soon as we know, with what happened and what we’re doing.",
      ),
    },
    {
      title: t("Yours to take or delete"),
      words: t(
        "Ask us any day to see, correct, take or delete them. After you leave you have 90 days to take them, and then we delete them.",
      ),
    },
    {
      title: t("Your part"),
      words: t(
        "Your school has the right to keep these records, tells families what the law asks it to, and brings only what it needs.",
      ),
    },
  ];

  return (
    <dl className="flex flex-col gap-5">
      {parts.map(({ title, words }) => (
        <div className="flex flex-col gap-1" key={title}>
          <dt className="text-sm font-medium">{title}</dt>
          <dd className="text-muted-foreground text-sm">{words}</dd>
        </div>
      ))}
    </dl>
  );
}
