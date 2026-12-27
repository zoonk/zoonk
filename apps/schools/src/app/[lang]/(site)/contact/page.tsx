import { SiteForm } from "@/components/site/site-form";
import { SitePage } from "@/components/site/site-page";
import { getFormWords } from "@/components/site/talk-field";
import { getPageMetadata } from "@/lib/page-metadata";
import { writeToUsAction } from "@/lib/talk-action";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page to write to Zoonk's schools team, in search results.",
      message: "Ask a question about Zoonk for Schools, or tell us what your school needs.",
    }),
    href: "/contact",
    title: t("Write to us"),
  });
}

async function MessageForm() {
  const [t, words] = await Promise.all([getExtracted(), getFormWords()]);

  return (
    <SiteForm
      action={writeToUsAction}
      fields={[
        { autoComplete: "name", label: t("Your name"), name: "name", required: true },
        { autoComplete: "email", kind: "email", label: t("Email"), name: "email", required: true },
        { autoComplete: "organization", label: t("School (optional)"), name: "school", wide: true },
        {
          kind: "long",
          label: t({
            description: "The box for what a visitor wants to tell or ask Zoonk's team.",
            message: "Your message",
          }),
          name: "words",
          required: true,
          wide: true,
        },
      ]}
      words={words}
    />
  );
}

export default async function ContactPage() {
  const t = await getExtracted();

  return (
    <SitePage closing={null} current="/contact" tone="violet">
      <CenterHero
        foot={110}
        title={t.rich({
          description:
            "The headline of the page to write to Zoonk's team. <em> marks the part on its own line.",
          message: "Ask us <em>anything.</em>",
          values: { em },
        })}
        tone="violet"
      >
        <div className="mt-10">
          <MessageForm />
        </div>
      </CenterHero>
    </SitePage>
  );
}
