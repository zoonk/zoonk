import { JoinLinks } from "@/components/settings/join-links";
import { SettingsPage } from "@/components/settings/settings-page";
import { getJoinLinks } from "@/lib/reads";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DoorClosedIcon, LogInIcon, MailIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/signing-in">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Signing in") };
}

async function Ways() {
  const t = await getExtracted();

  const ways = [
    { icon: LogInIcon, name: "Google" },
    { icon: LogInIcon, name: "Apple" },
    { icon: MailIcon, name: t("A code to their email") },
    {
      icon: DoorClosedIcon,
      line: t("Everything closes for them on their next tap"),
      name: t("When somebody leaves"),
    },
  ];

  return (
    <ListGroup>
      {ways.map(({ icon: Icon, line, name }) => (
        <ListRow key={name}>
          <ListRowIcon>
            <Icon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
            {line && <ListRowDescription>{line}</ListRowDescription>}
          </ListRowContent>
        </ListRow>
      ))}
    </ListGroup>
  );
}

export default async function SigningInPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      measure="column"
      params={params}
      render={async ({ address }) => (
        <>
          <Ways />
          <JoinLinks company={address} links={await getJoinLinks(address)} />
        </>
      )}
      title={t("Signing in")}
    />
  );
}
