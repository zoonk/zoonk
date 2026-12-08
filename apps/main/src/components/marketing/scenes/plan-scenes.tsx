import { ProductWindow } from "@/components/public/product-window";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { QUANTITY_UNIT_CLASS } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CalendarPlusIcon,
  FileTextIcon,
  ImageIcon,
  LinkIcon,
  PresentationIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { TextLines } from "./drawing-kit";
import { Kind, Mono, SceneBody, SceneHead, SceneRow, SceneRows, TodoMark } from "./scene-kit";
import { getUploadNames } from "./upload-names";

async function LessonCount({ count }: { count: number }) {
  const t = await getExtracted("marketing");

  return (
    <Mono>
      {t({
        description: "A number of lessons in a part of a study plan.",
        message: "{count, plural, one {# lesson} other {# lessons}}",
        values: { count },
      })}
    </Mono>
  );
}

type PlanRow = { lessons: number; status: "done" | "next" | "skipped" | "todo"; title: string };

async function PlanList({
  rows,
  title,
  trail,
}: {
  rows: readonly PlanRow[];
  title: string;
  trail?: ReactNode;
}) {
  const t = await getExtracted("marketing");

  return (
    <ProductWindow>
      <SceneHead title={title} trail={trail} />
      <SceneBody className="py-2">
        <SceneRows>
          {rows.map((row) => (
            <SceneRow
              key={row.title}
              lead={<StatusMark status={row.status} />}
              muted={row.status === "skipped" || row.status === "done"}
              trail={
                row.status === "skipped" ? (
                  <Mono>
                    {t({
                      description:
                        "[item-status] Status of an individual chapter or study step that was skipped.",
                      message: "Skipped",
                    })}
                  </Mono>
                ) : (
                  <LessonCount count={row.lessons} />
                )
              }
            >
              {row.title}
            </SceneRow>
          ))}
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

export async function CareerPlan() {
  const { career } = await getExampleSet();
  const [next, ...later] = career.topics;

  return (
    <PlanList
      rows={[
        { lessons: 0, status: "skipped", title: career.skipped },
        { lessons: next.lessons, status: "next", title: next.title },
        ...later.map((topic) => ({
          lessons: topic.lessons,
          status: "todo" as const,
          title: topic.title,
        })),
      ]}
      title={career.name}
    />
  );
}

/** A business goal taught as skills, with the lessons each takes; nothing promises a result. */
export async function BusinessPlan() {
  const t = await getExtracted("marketing");

  return (
    <PlanList
      rows={[
        { lessons: 6, status: "done", title: t("Who your first customers are") },
        { lessons: 7, status: "next", title: t("Where they already look") },
        { lessons: 8, status: "todo", title: t("Your first offer") },
        { lessons: 7, status: "todo", title: t("Asking for the sale") },
        { lessons: 6, status: "todo", title: t("Asking for referrals") },
      ]}
      title={t("Your first 10 customers")}
      trail={<Mono>{t("34 lessons")}</Mono>}
    />
  );
}

export async function TopicCourse() {
  const [t, { topic }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);

  return (
    <ProductWindow>
      <SceneHead title={topic.name} />
      <SceneBody className="py-2">
        <ol className="flex flex-col">
          {topic.chapters.map((chapter, index) => (
            <li className="flex min-h-11 items-center gap-3 border-b py-2.5" key={chapter}>
              <Mono className="w-4 text-center">{String(index + 1)}</Mono>
              <span className="min-w-0 grow text-sm leading-5 font-medium">{chapter}</span>
              {index === 0 && <StatusMark status="next" />}
            </li>
          ))}
          <li className="text-muted-foreground flex min-h-11 items-center gap-3 py-2.5 text-sm">
            <span className="w-4" />
            {t({
              description: "Ends a list of a course's chapters.",
              message: "{count, plural, one {# more chapter} other {# more chapters}}",
              values: { count: topic.laterChapters },
            })}
          </li>
        </ol>
      </SceneBody>
    </ProductWindow>
  );
}

const SHORT_ANSWER_MINUTES = 5;

export async function ShortAnswer() {
  const [t, minutes] = await Promise.all([getExtracted("marketing"), getMinutesFormatter()]);

  return (
    <ProductWindow>
      <SceneHead title={t("Short answer")} trail={<Mono>{minutes(SHORT_ANSWER_MINUTES)}</Mono>} />
      <SceneBody>
        <p className="text-title">{t("Why is the sky blue?")}</p>
        <p className="mt-3 text-base leading-7">
          {t(
            "Sunlight holds every color. Air scatters blue light far more than red, so blue reaches your eyes from every part of the sky.",
          )}
        </p>
        <TextLines className="mt-4" count={3} />
      </SceneBody>
    </ProductWindow>
  );
}

export async function SchoolPlan() {
  const [t, files] = await Promise.all([getExtracted("marketing"), getUploadNames()]);

  return (
    <ProductWindow>
      <SceneHead title={t("Linear algebra exam")} trail={<Mono>{t("14 days left")}</Mono>} />
      <SceneBody>
        <div className="bg-muted/60 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium">
          <PresentationIcon aria-hidden="true" className="size-3.5" />
          {t({
            description:
              "Where a study plan came from: the files the learner uploaded, as in “From: lecture-slides.pdf, syllabus.pdf”.",
            message: "From: {files}",
            values: { files: `${files.slides}, ${files.syllabus}` },
          })}
        </div>
        <SceneRows className="mt-3">
          <SceneRow lead={<StatusMark status="next" />} trail={<Mono>{t("Today")}</Mono>}>
            {t("Vectors and linear combinations")}
          </SceneRow>
          <SceneRow lead={<TodoMark />} muted trail={<Mono>{t("Tomorrow")}</Mono>}>
            {t("Matrix multiplication")}
          </SceneRow>
          <SceneRow lead={<TodoMark />} muted trail={<Mono>{t("Day 3")}</Mono>}>
            {t("Determinants")}
          </SceneRow>
          <SceneRow lead={<Kind kind="mock" />} trail={<Mono>{t("Day 13")}</Mono>}>
            {t("Practice exam")}
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

const FILE_ICONS = {
  doc: FileTextIcon,
  image: ImageIcon,
  link: LinkIcon,
  slides: PresentationIcon,
};

export async function MaterialScene() {
  const [t, uploads] = await Promise.all([getExtracted("marketing"), getUploadNames()]);

  const files = [
    { icon: "doc", name: uploads.syllabus },
    { icon: "slides", name: uploads.lecture("07") },
    { icon: "image", name: t("Photo of my notes") },
    { icon: "link", name: t("Link to the course page") },
  ] as const;

  return (
    <ProductWindow>
      <SceneHead title={t("Your material")} />
      <SceneBody className="py-2">
        <SceneRows>
          {files.map((file) => {
            const Icon = FILE_ICONS[file.icon];

            return (
              <SceneRow
                key={file.name}
                lead={<Icon aria-hidden="true" className="text-muted-foreground size-4" />}
                trail={<DoneMark className="size-3.5" />}
              >
                {file.name}
              </SceneRow>
            );
          })}
        </SceneRows>
      </SceneBody>
      <div className="flex items-center gap-3 border-t px-5 py-3.5 sm:px-6">
        <CalendarPlusIcon aria-hidden="true" className="size-4" />
        <span className="text-sm font-semibold">{t("A plan of 6 chapters, built from these")}</span>
      </div>
    </ProductWindow>
  );
}

export async function PlacementResult() {
  const [t, { career }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);
  const [first, second] = career.topics;

  return (
    <ProductWindow>
      <SceneHead title={t("Short test")} trail={<Mono>{t("8 of 10 right")}</Mono>} />
      <SceneBody className="py-2">
        <SceneRows>
          <SceneRow
            lead={<StatusMark status="skipped" />}
            muted
            trail={<Mono>{t("You know this")}</Mono>}
          >
            {career.skipped}
          </SceneRow>
          <SceneRow
            lead={<StatusMark status="next" />}
            trail={<LessonCount count={first.lessons} />}
          >
            {first.title}
          </SceneRow>
          <SceneRow lead={<TodoMark />} muted trail={<LessonCount count={second.lessons} />}>
            {second.title}
          </SceneRow>
        </SceneRows>
      </SceneBody>
      <div className="border-t px-5 py-3.5 sm:px-6">
        <span className="border-input inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium">
          {t("Test out of a chapter")}
        </span>
      </div>
    </ProductWindow>
  );
}

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

export async function LevelResult() {
  const t = await getExtracted("marketing");

  return (
    <ProductWindow>
      <SceneHead title={t("Level test")} />
      <SceneBody>
        <span className="text-readout text-5xl">
          {LEVELS[2]} <span className={QUANTITY_UNIT_CLASS}>{t("your level")}</span>
        </span>
        <div className="mt-5 grid grid-cols-6 gap-1">
          {LEVELS.map((level, index) => (
            <span className="flex flex-col items-center gap-1.5" key={level}>
              <span
                className={cn(
                  "h-2 w-full rounded-full",
                  index < 2 && "bg-success",
                  index === 2 && "ring-success ring-[1.5px] ring-inset",
                  index > 2 && "bg-surface-3",
                )}
              />
              <Mono className={cn(index === 2 && "text-foreground")}>{level}</Mono>
            </span>
          ))}
        </div>
        <SceneRows className="mt-4 border-t">
          <SceneRow lead={<StatusMark status="skipped" />} muted>
            {t("A1 and A2 skipped")}
          </SceneRow>
          <SceneRow lead={<StatusMark status="next" />}>{t("Your plan starts at B1")}</SceneRow>
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}
