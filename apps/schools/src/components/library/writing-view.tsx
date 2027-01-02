"use client";

import { type SharedTask } from "@zoonk/core/schools/library/library-contract";
import { WritingSheet } from "@zoonk/print/documents/writing-sheet";
import { PrintArea } from "@zoonk/print/print-area";
import { getPaper } from "@zoonk/utils/paper-size";
import { TextFirst } from "../writing/text-first";

/** Something to write as the class will read it, and the same on paper when it's printed. */
export function WritingView({
  details,
  place,
  school,
  task: {
    content: { request, texts, title },
    language,
  },
}: {
  details: string[];
  place: string;
  school: { crestUrl: string | null; name: string };
  task: SharedTask;
}) {
  return (
    <>
      <div className="max-w-column flex flex-col gap-6" lang={language}>
        <p className="text-base leading-7 whitespace-pre-line">{request}</p>
        <div className="flex flex-col gap-3">
          {texts.map((text) => (
            <TextFirst key={text.title} linksToSource text={text} />
          ))}
        </div>
      </div>
      <PrintArea>
        <WritingSheet
          details={details}
          id="writing"
          lang={language}
          paper={getPaper(place)}
          request={request}
          school={school}
          texts={texts}
          title={title}
        />
      </PrintArea>
    </>
  );
}
