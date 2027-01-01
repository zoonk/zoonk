type JsonLdValue = boolean | number | string | JsonLdObject | JsonLdValue[];
export type JsonLdObject = { [key: string]: JsonLdValue | undefined };

/** `<` can't close the script tag once escaped, so text from content can't break out of it. */
export function serializeJsonLd(data: JsonLdObject): string {
  return JSON.stringify(data).replaceAll("<", String.raw`\u003c`);
}

export function JsonLd({ items }: { items: JsonLdObject[] }) {
  return items.map((item) => {
    const json = serializeJsonLd(item);

    return (
      <script
        // oxlint-disable-next-line react/no-danger -- JSON-LD must be raw JSON; `serializeJsonLd` escapes `<`.
        dangerouslySetInnerHTML={{ __html: json }}
        key={json}
        type="application/ld+json"
      />
    );
  });
}

export function faqJsonLd(
  questions: readonly { answer: string; question: string }[],
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.map((item) => ({
      "@type": "Question",
      acceptedAnswer: { "@type": "Answer", text: item.answer },
      name: item.question,
    })),
  };
}
