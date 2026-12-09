import { routing } from "@/i18n/routing";
import { OpenGraphBrand } from "@/lib/metadata/open-graph-brand";
import { getOpenGraphTitleWeight } from "@/lib/metadata/open-graph-title-weight";
import { getOpenGraphWordBreak } from "@/lib/metadata/open-graph-word-break";
import { PAPER_COLORS, SUBJECT_COLORS } from "@/lib/metadata/paper-palette";
import { shareCardFonts } from "@/lib/metadata/share-card-fonts";
import { ShareCardIcon } from "@/lib/metadata/share-card-icon";
import { SHARE_CARD_SIZE } from "@/lib/metadata/share-card-image";
import { getLocaleExampleGoals } from "@/lib/public/examples/example-goals";
import { SOLUTION_SLUGS } from "@/lib/public/marketing-pages";
import { SOLUTION_MARKS } from "@/lib/public/solution-marks";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";
import { CornerDownLeftIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ImageResponse } from "next/og";

/**
 * Vercel bundles routes with the same limits into one function; a limit of the share cards' own
 * keeps sharp, `next/og` and their fonts out of the function the app's API routes run in. A card
 * draws in well under a second.
 */
export const maxDuration = 10;

/** The first examples fade out, the last one running off the card's bottom edge. */
const EXAMPLE_FADES = [{ opacity: 0.8 }, { opacity: 0.5 }, { opacity: 0.24 }];

export function generateStaticParams() {
  return routing.locales.map((language) => ({ lang: language }));
}

function GoalField({ action, example, lead }: { action: string; example: string; lead: string }) {
  return (
    <div
      style={{
        alignItems: "center",
        background: PAPER_COLORS.paper,
        border: `1.5px solid ${PAPER_COLORS.hairline}`,
        borderRadius: 30,
        boxShadow: `0 18px 44px -12px ${PAPER_COLORS.shadow}`,
        display: "flex",
        gap: 14,
        height: 120,
        marginTop: 44,
        padding: "0 20px 0 40px",
      }}
    >
      <span
        style={{
          flexShrink: 0,
          fontSize: 34,
          fontWeight: getOpenGraphTitleWeight(lead),
          letterSpacing: "-0.02em",
          whiteSpace: "nowrap",
        }}
      >
        {lead}
      </span>

      <span
        style={{
          alignItems: "center",
          display: "flex",
          flexGrow: 1,
          fontSize: 34,
          letterSpacing: "-0.015em",
          minWidth: 0,
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        {example}
        <span
          style={{
            background: PAPER_COLORS.ink,
            flexShrink: 0,
            height: 44,
            marginLeft: 4,
            width: 3,
          }}
        />
      </span>

      <span
        style={{
          alignItems: "center",
          background: PAPER_COLORS.ink,
          borderRadius: 18,
          color: PAPER_COLORS.paper,
          display: "flex",
          flexShrink: 0,
          fontSize: 28,
          fontWeight: 500,
          gap: 14,
          height: 80,
          letterSpacing: "-0.015em",
          padding: "0 26px",
          whiteSpace: "nowrap",
        }}
      >
        {action}
        <span
          style={{
            alignItems: "center",
            border: "1.5px solid rgba(255, 255, 255, 0.35)",
            borderRadius: 9,
            display: "flex",
            height: 36,
            justifyContent: "center",
            width: 36,
          }}
        >
          <ShareCardIcon
            color={PAPER_COLORS.paper}
            icon={CornerDownLeftIcon}
            size={20}
            strokeWidth={2.2}
          />
        </span>
      </span>
    </div>
  );
}

/** The landing's start screen: its question, the goal box with its placeholder typed in, and its first examples. */
export async function GET(_request: Request, { params }: RouteContext<"/[lang]/share-card">) {
  const { lang } = await params;
  const locale = isValidLocale(lang) ? lang : DEFAULT_LOCALE;
  const [t, goals] = await Promise.all([getExtracted({ locale }), getLocaleExampleGoals(locale)]);
  const lead = t("I want to");

  const question = t({
    description: "The home page's one question. Portuguese says “objetivo” for goal.",
    message: "What's your goal?",
  });

  const examples = SOLUTION_SLUGS.slice(0, EXAMPLE_FADES.length).map((slug, index) => ({
    ...EXAMPLE_FADES[index],
    slug,
    words: `${lead} ${goals[slug]}`,
    ...SOLUTION_MARKS[slug],
  }));

  return new ImageResponse(
    <div
      style={{
        background: PAPER_COLORS.ground,
        color: PAPER_COLORS.ink,
        display: "flex",
        flexDirection: "column",
        fontFamily: "Geist",
        height: "100%",
        padding: "56px 64px 0",
        width: "100%",
        wordBreak: getOpenGraphWordBreak(locale),
      }}
    >
      <OpenGraphBrand size={40} />

      <div
        style={{
          display: "flex",
          fontSize: 92,
          fontWeight: getOpenGraphTitleWeight(question),
          justifyContent: "center",
          letterSpacing: "-0.045em",
          lineHeight: 1,
          marginTop: 36,
          textAlign: "center",
          whiteSpace: "nowrap",
        }}
      >
        {question}
      </div>

      <GoalField
        action={t("Build my plan")}
        example={t({
          description:
            "Example placeholder in the home goal box after ‘I want to’. It should start with a verb that completes the sentence.",
          message: "learn to draw portraits",
        })}
        lead={lead}
      />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 28,
          marginTop: 44,
          paddingLeft: 42,
        }}
      >
        {examples.map((example) => (
          <div
            key={example.slug}
            style={{
              alignItems: "center",
              display: "flex",
              fontSize: 32,
              gap: 22,
              letterSpacing: "-0.015em",
              opacity: example.opacity,
              whiteSpace: "nowrap",
            }}
          >
            <ShareCardIcon
              color={SUBJECT_COLORS[example.subject].text}
              icon={example.icon}
              size={34}
              strokeWidth={1.8}
            />
            {example.words}
          </div>
        ))}
      </div>
    </div>,
    { ...SHARE_CARD_SIZE, fonts: shareCardFonts },
  );
}
