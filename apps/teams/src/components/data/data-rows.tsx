import { type CompanyFile } from "@/lib/company-files";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  BookOpenIcon,
  DownloadIcon,
  type LucideIcon,
  MessagesSquareIcon,
  PhoneIcon,
  ShieldIcon,
  UsersIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";

type Taken = { file: CompanyFile; icon: LucideIcon; label: string; what: string };

/** Each file is a link of the browser's own, so it downloads with nothing else running. */
export async function TakeRows({ company }: { company: string }) {
  const t = await getExtracted();

  const rows: Taken[] = [
    {
      file: "courses",
      icon: BookOpenIcon,
      label: t("Courses"),
      what: t("Every lesson, word for word"),
    },
    {
      file: "people",
      icon: UsersIcon,
      label: t("People and what they finished"),
      what: t("A spreadsheet"),
    },
    { file: "proof", icon: ShieldIcon, label: t("Proof of training"), what: t("A spreadsheet") },
  ];

  return (
    <ListGroup>
      {rows.map(({ file, icon: Icon, label, what }) => (
        <a
          className={LIST_ROW_INTERACTIVE_CLASS}
          download
          href={`/api/data/${company}/${file}`}
          key={file}
        >
          <ListRowIcon>
            <Icon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
            <ListRowDescription>{what}</ListRowDescription>
          </ListRowContent>
          <DownloadIcon
            aria-hidden="true"
            className="text-muted-foreground size-4 shrink-0 self-center"
          />
        </a>
      ))}
    </ListGroup>
  );
}

export async function KeptRows() {
  const t = await getExtracted();

  const rows = [
    {
      icon: ShieldIcon,
      label: t("Proof of training"),
      long: t({
        description: "How long proof of training is kept.",
        message: "While its law asks",
      }),
    },
    {
      icon: MessagesSquareIcon,
      label: t("Words from a practice"),
      long: t({ description: "How long the words of a practice are kept.", message: "30 days" }),
    },
    {
      icon: PhoneIcon,
      label: t("Sound from a practice call"),
      long: t({ description: "How long the sound of a call is kept.", message: "Never kept" }),
    },
  ];

  return (
    <ListGroup>
      {rows.map(({ icon: Icon, label, long }) => (
        <ListRow key={label}>
          <ListRowIcon>
            <Icon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{long}</ListRowTrailing>
        </ListRow>
      ))}
    </ListGroup>
  );
}
