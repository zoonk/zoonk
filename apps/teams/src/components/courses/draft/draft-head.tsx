import { HeadLine, ThingHead } from "@/components/look/thing-head";
import { getDocumentPath } from "@/lib/training-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { FileTextIcon, GlobeIcon, ScaleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type SeenTraining } from "../seen-training";

function FromWhat({
  company,
  training: { documents, official },
}: {
  company: string;
  training: SeenTraining;
}) {
  const t = useExtracted();
  const [document] = documents;
  const [source] = official ?? [];

  if (document) {
    const Icon = document.isFile ? FileTextIcon : GlobeIcon;

    return (
      <HeadLine>
        <Icon aria-hidden="true" />
        <LearnLink
          className="hover:text-foreground min-w-0 wrap-anywhere underline-offset-4 hover:underline"
          href={getDocumentPath({ company, documentId: document.id })}
        >
          {t({
            description:
              "Under a new course's name: the document it was written from. {count} is how many more there are, and 0 for none.",
            message:
              "{count, plural, =0 {From {title}} one {From {title} and # more} other {From {title} and # more}}",
            values: { count: documents.length - 1, title: document.title },
          })}
        </LearnLink>
      </HeadLine>
    );
  }

  if (official === null) {
    return null;
  }

  return (
    <HeadLine>
      <ScaleIcon aria-hidden="true" />
      {source
        ? t({
            description:
              "[official-source] Under a new course's name, when no file was given: the official text it was written from.",
            message: "From {title}",
            values: { title: source.title },
          })
        : t({
            description:
              "Under “Written from”, for a course with no file, when no official text on it was found or could be read.",
            message: "We found no official source. Check each lesson.",
          })}
    </HeadLine>
  );
}

/** Its ground turns to the company's color once its lessons are written. */
export function DraftHead({
  color,
  company,
  training,
}: {
  color: string | null;
  company: string;
  training: SeenTraining;
}) {
  const { picture, stage, title } = training;

  return (
    <ThingHead
      ground={stage === "written" ? { company: color } : "neutral"}
      picture={picture}
      title={title}
    >
      <FromWhat company={company} training={training} />
    </ThingHead>
  );
}
