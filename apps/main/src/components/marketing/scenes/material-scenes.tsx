import { ProductWindow } from "@/components/public/product-window";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { DoneMark, StatusMark } from "@zoonk/learn/_components/status-mark";
import { FileTextIcon, ImageIcon, LinkIcon, ListChecksIcon, PresentationIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { EXAMPLE_LESSON_MINUTES, EXAMPLE_PRACTICE_MINUTES } from "../example-lessons";
import { Kind, Mono, SceneBody, SceneHead, SceneRow, SceneRows, TodoMark } from "./scene-kit";
import { getUploadNames } from "./upload-names";

export async function SchoolPlan() {
  const [t, files, minutes] = await Promise.all([
    getExtracted("marketing"),
    getUploadNames(),
    getMinutesFormatter(),
  ]);

  return (
    <ProductWindow>
      <SceneHead
        title={t("Linear algebra exam")}
        trail={
          <Mono>
            {t({
              description: "Beside an exam's name: it takes place two weeks from now.",
              message: "in 14 days",
            })}
          </Mono>
        }
      />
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
          <SceneRow
            lead={<StatusMark status="next" />}
            trail={<Mono>{minutes(EXAMPLE_LESSON_MINUTES)}</Mono>}
          >
            {t("Vectors and linear combinations")}
          </SceneRow>
          <SceneRow lead={<TodoMark />} trail={<Mono>{minutes(EXAMPLE_LESSON_MINUTES)}</Mono>}>
            {t("Matrix multiplication")}
          </SceneRow>
          <SceneRow lead={<TodoMark />} trail={<Mono>{minutes(EXAMPLE_LESSON_MINUTES)}</Mono>}>
            {t("Determinants")}
          </SceneRow>
          <SceneRow
            lead={<Kind kind="practice" />}
            trail={<Mono>{minutes(EXAMPLE_PRACTICE_MINUTES)}</Mono>}
          >
            {t("Practice")}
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
        <ListChecksIcon aria-hidden="true" className="size-4" />
        <span className="text-sm font-semibold">{t("A plan of 6 chapters, built from these")}</span>
      </div>
    </ProductWindow>
  );
}
