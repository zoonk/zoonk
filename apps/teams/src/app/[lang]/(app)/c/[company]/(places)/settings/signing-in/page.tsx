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
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoorClosedIcon, LogInIcon, type LucideIcon, MailIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/signing-in">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Logging in") };
}

type Way = { icon: LucideIcon; line?: string; name: string };

/** What each says is all there is: nobody turns one on or off. */
function WayRows({ ways }: { ways: readonly Way[] }) {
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

async function Ways() {
  const t = await getExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over the ways people log in to their company's training, such as Google.",
          message: "How people log in",
        })}
      </PageSectionTitle>
      <WayRows
        ways={[
          { icon: LogInIcon, name: "Google" },
          { icon: LogInIcon, name: "Apple" },
          { icon: MailIcon, name: t("A code to their email") },
          {
            icon: DoorClosedIcon,
            line: t("Everything closes for them on their next tap"),
            name: t("When somebody leaves"),
          },
        ]}
      />
    </PageSection>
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
          <JoinLinks company={address} links={await getJoinLinks(address)} />
          <Ways />
        </>
      )}
      title={t("Logging in")}
    />
  );
}
