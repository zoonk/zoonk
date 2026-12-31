import { CourseMenu } from "@/components/courses/course-menu";
import { NewLessons } from "@/components/courses/need/new-lessons";
import { WhatFits } from "@/components/courses/need/what-fits";
import { type SeenTraining } from "@/components/courses/seen-training";
import { getCompanyPath } from "@/lib/company-paths";
import { getWhatFits } from "@/lib/my-library";
import { getSituations } from "@/lib/my-practice";
import { getDocuments, getLessonsToAdd, getPoints, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { listToAdd } from "../list-to-add";
import { DraftBar } from "./draft-bar";
import { DraftBody } from "./draft-body";
import { DraftHead } from "./draft-head";
import { listToSettle } from "./list-to-settle";

type OfDraft = { company: string; training: SeenTraining };

async function getBack(company: string) {
  const t = await getExtracted();
  return { href: getCompanyPath(company, "/courses"), label: t("Courses") };
}

/** Its lessons by name, and what's there already for the same need. Nothing is written yet. */
async function NamedPage({ company, training }: OfDraft) {
  const trainingId = training.id;

  const [back, cost, fits] = await Promise.all([
    getBack(company),
    getWritingCost(company).then(readyOrMissing),
    getWhatFits({ company, trainingId }).then(readyOrMissing),
  ]);

  return (
    <PlaceChildPage
      actions={<CourseMenu company={company} training={training} />}
      back={back}
      title={training.title}
    >
      <WhatFits company={company} fits={fits} trainingId={trainingId}>
        <NewLessons company={company} cost={cost} training={training} />
      </WhatFits>
    </PlaceChildPage>
  );
}

async function ReadPage({ color, company, training }: OfDraft & { color: string | null }) {
  const trainingId = training.id;

  const [back, cost, situations, documents, points] = await Promise.all([
    getBack(company),
    getWritingCost(company).then(readyOrMissing),
    getSituations(company).then(readyOrMissing),
    getDocuments(company).then(readyOrMissing),
    training.left.openPoints > 0
      ? getPoints({ company, trainingId }).then((seen) => readyOrMissing(seen).points)
      : [],
  ]);

  const items = listToSettle(training, { points });
  const pointIds = listToAdd(points).map(({ id }) => id);

  const toWrite =
    pointIds.length > 0 ? await getLessonsToAdd({ company, pointIds, trainingId }) : null;

  return (
    <PlaceChildPage
      actions={<CourseMenu company={company} training={training} />}
      back={back}
      bar={
        <DraftBar
          company={company}
          cost={cost}
          isSettled={items.length === 0}
          training={training}
        />
      }
      header={<DraftHead color={color} company={company} training={training} />}
    >
      <DraftBody
        company={company}
        cost={cost}
        items={items}
        signable={documents
          .filter(({ isWhole }) => isWhole)
          .map(({ id, title }) => ({ id, title }))}
        situations={situations}
        toWrite={toWrite}
        training={training}
      />
    </PlaceChildPage>
  );
}

const NOT_WRITTEN: ReadonlySet<SeenTraining["stage"]> = new Set(["named", "naming", "notNamed"]);

/** One page from the first second somebody asks for a course until somebody says yes to it. */
export function DraftPage(props: OfDraft & { color: string | null }) {
  return NOT_WRITTEN.has(props.training.stage) ? <NamedPage {...props} /> : <ReadPage {...props} />;
}
