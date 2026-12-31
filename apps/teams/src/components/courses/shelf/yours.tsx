import { FreshVisit } from "@/components/app/fresh-visit";
import { MyCourses } from "@/components/given/my-courses";
import { getMyPlace } from "@/lib/my-company";
import { getMyCourses } from "@/lib/my-learning";
import { getPaths } from "@/lib/my-paths";
import { getGoing, getProposals, getTrainings } from "@/lib/my-trainings";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { getExtracted } from "next-intl/server";
import { Shelf } from "./course-shelf";
import { type Shelved } from "./courses-page";
import { listShelf } from "./list-shelf";
import { ShelfTabs } from "./shelf-tabs";

/** More than somebody sees at a glance, so their number is worth a place on the tab. */
const MANY = 20;

/** Each part is for whoever may see it, and the shelf holds what this person gets. */
function orElse<Data, Other>(answer: TeamsAnswer<Data>, other: Other): Data | Other {
  return answer.status === "ready" ? answer.data : other;
}

/** Whoever only learns has theirs on Home, and here what's open to anybody. */
async function Learns({ company }: { company: string }) {
  const seen = readyOrMissing(await getMyCourses(company));

  return (
    <FreshVisit>
      <MyCourses company={company} {...seen} />
    </FreshVisit>
  );
}

export async function Yours({
  company,
  params,
  tabs,
}: Shelved & { params: Promise<{ company: string }> }) {
  const [t, { leads, role }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "courses" }),
  ]);

  const writes = role !== "learns";
  const leadsSome = leadsPeople({ leads, role });

  if (!writes && !leadsSome) {
    return <Learns company={company} />;
  }

  const [trainings, going, proposals, paths] = await Promise.all([
    writes ? getTrainings(company).then(readyOrMissing) : null,
    getGoing(company).then((answer) => orElse(answer, null)),
    getProposals(company).then((answer) => orElse(answer, [])),
    writes && !leadsSome ? getPaths(company).then((answer) => orElse(answer, [])) : [],
  ]);

  const items = listShelf({ going, paths, proposals, trainings });

  if (items.length === 0) {
    return (
      <>
        {tabs}
        <p className="text-muted-foreground">{t("No courses yet")}</p>
      </>
    );
  }

  return (
    <Shelf
      company={company}
      items={items}
      tabs={
        writes && (
          <ShelfTabs
            company={company}
            current="yours"
            yours={items.length > MANY ? items.length : undefined}
          />
        )
      }
      today={going?.today ?? new Date()}
    />
  );
}
