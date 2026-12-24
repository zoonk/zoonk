import { SchoolLine } from "@/components/family/school-line";
import { getSentMessagePath, getTalkPath } from "@/lib/school-paths";
import { type ListedTalk } from "@zoonk/core/schools/messages/list-talks";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import {
  CURRENT_ROW_CLASS,
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { UsersIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { Face } from "../class/face";
import { AudienceName } from "./audience-name";

/** The other person, a class for a message to many, or the school when it wrote itself. */
function Who({
  initials,
  isToMany,
  school,
}: {
  initials: string | null;
  isToMany: boolean;
  school: MySchool | undefined;
}) {
  if (initials) {
    return <Face className="size-10" initials={initials} />;
  }

  return isToMany ? (
    <span className="bg-muted flex size-10 items-center justify-center rounded-full">
      <UsersIcon aria-hidden="true" className="size-4.5" />
    </span>
  ) : (
    <CompanyMark
      className="size-10 rounded-full"
      color={school?.color}
      logo={school?.crestUrl}
      name={school?.name ?? ""}
    />
  );
}

/** Everyone this person is writing with, the last one first. A dot is something they haven't read. */
export async function TalkList({
  currentId,
  schools,
  talks,
}: {
  /** The one open beside it. */
  currentId?: string;
  schools: readonly MySchool[];
  talks: readonly ListedTalk[];
}) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);
  const isSeveral = new Set(talks.map(({ schoolId }) => schoolId)).size > 1;

  return (
    <ListGroup>
      {talks.map(({ audience, children, id, initials, isNew, language, name, schoolId, words }) => {
        const school = schools.find((one) => one.id === schoolId);

        return (
          <ListRowLink
            aria-current={currentId === id ? "page" : undefined}
            className={currentId === id ? CURRENT_ROW_CLASS : undefined}
            href={audience ? getSentMessagePath(id) : getTalkPath(id)}
            key={id}
          >
            <ListRowLeading>
              <Who initials={initials} isToMany={audience !== null} school={school} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className={isNew ? "font-semibold" : undefined}>
                {audience ? <AudienceName audience={audience} /> : (name ?? school?.name)}
                {children.length > 0 && (
                  <span className="text-muted-foreground font-normal">
                    {` · ${format.list(children)}`}
                  </span>
                )}
              </ListRowTitle>
              <ListRowDescription className="line-clamp-1" lang={language}>
                {words}
              </ListRowDescription>
              {isSeveral && name && <SchoolLine school={school} />}
            </ListRowContent>
            {isNew && (
              <span className="flex self-center">
                <span aria-hidden="true" className="bg-foreground size-2.5 rounded-full" />
                <span className="sr-only">
                  {t({ description: "A message nobody read yet.", message: "New" })}
                </span>
              </span>
            )}
          </ListRowLink>
        );
      })}
    </ListGroup>
  );
}
