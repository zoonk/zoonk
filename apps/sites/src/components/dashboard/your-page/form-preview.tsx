"use client";

import { PagePreview, type PreviewedPage } from "../page-preview";
import { FormSample } from "./form-sample";
import { type PageWords } from "./page-form";
import { type useShownLook } from "./use-shown-look";

/** The page as someone is changing it, beside the form, and the button that only its lessons have. */
export function FormPreview({
  canManage,
  logo,
  page,
  shown: { drawn, scheme },
  words: { color, line, links, name },
}: {
  canManage: boolean;
  logo: string | null;
  page: PreviewedPage;
  shown: ReturnType<typeof useShownLook>;
  words: PageWords;
}) {
  return (
    <div className="bg-muted sticky top-20 hidden flex-col gap-4 rounded-2xl p-8 lg:flex">
      <PagePreview
        color={color}
        line={line}
        links={links ?? []}
        logo={logo}
        look={drawn}
        name={name}
        page={page}
        // Only who changes it has the moon that shows its other side.
        scheme={canManage ? scheme : undefined}
      />
      {canManage && drawn && (
        <FormSample lesson={page.companyCourses[0]} look={drawn} scheme={scheme} />
      )}
    </div>
  );
}
