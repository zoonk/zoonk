import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { CompanyMark } from "../../components/company-mark";
import { ProjectPicture } from "./project-picture";
import { PersonRowWords } from "./rows";
import { type PersonBrand } from "./timeline";

const MAX_WORK = 3;

/** What someone can do. A check is a test they passed here, alone. */
export function SkillWords({
  facts,
  hasMarks,
  isMuted = false,
  isTested,
  name,
}: {
  /** What stands behind it. */
  facts: readonly string[];
  /** Whether any skill in the list has a check, so every name starts at one edge. */
  hasMarks: boolean;
  isMuted?: boolean;
  isTested: boolean;
  name: string;
}) {
  return (
    <>
      {hasMarks && (
        <span className={cn("flex w-5 shrink-0 justify-center", isMuted && "opacity-50")}>
          {isTested && (
            <CheckIcon aria-hidden="true" className="text-success size-4 translate-y-[2.0833%]" />
          )}
        </span>
      )}
      <PersonRowWords facts={facts} isMuted={isMuted} title={name} />
    </>
  );
}

/** The work a skill shows in: projects by their pictures, then companies by their marks. */
export function SkillWork({
  brands,
  pictures,
}: {
  brands: readonly PersonBrand[];
  pictures: readonly { id: string; imageUrl: string }[];
}) {
  const shown = pictures.slice(0, MAX_WORK);

  return (
    <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5 empty:hidden">
      {shown.map(({ id, imageUrl }) => (
        <ProjectPicture className="h-8 w-12 rounded-md" imageUrl={imageUrl} key={id} sizes="3rem" />
      ))}
      {brands.slice(0, MAX_WORK - shown.length).map(({ color, logo, name }) => (
        <CompanyMark className="size-8" color={color} key={name} logo={logo} name={name} />
      ))}
    </span>
  );
}
