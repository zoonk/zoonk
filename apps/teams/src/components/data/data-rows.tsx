import { getCompanyPath } from "@/lib/company-paths";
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
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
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

type Taken = { href: string; icon: LucideIcon; label: string; what: string };

/** Each file is a link of the browser's own, so it downloads with nothing else running. */
export async function TakeRows({ company }: { company: string }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const rows: Taken[] = [
    {
      href: `/api/data/${company}/courses`,
      icon: BookOpenIcon,
      label: t("Courses"),
      what: t("Every lesson, word for word"),
    },
    {
      href: `/api/tables/training?company=${company}`,
      icon: UsersIcon,
      label: t("People and what they finished"),
      what: t("A spreadsheet"),
    },
    {
      href: getPathname({ href: getCompanyPath(company, "/settings/data/proof"), locale }),
      icon: ShieldIcon,
      label: t("Proof of training"),
      what: t({
        description:
          "Under a company's proof of training, which downloads as a file that opens in any browser.",
        message: "A page for each person, to read or print",
      }),
    },
    {
      href: `/api/data/${company}/proof`,
      icon: ShieldIcon,
      label: t("Proof of training"),
      what: t("A spreadsheet"),
    },
  ];

  return (
    <ListGroup>
      {rows.map(({ href, icon: Icon, label, what }) => (
        <a className={LIST_ROW_INTERACTIVE_CLASS} download href={href} key={href}>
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
