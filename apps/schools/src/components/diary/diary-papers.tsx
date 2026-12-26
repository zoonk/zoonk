import { type DiaryFacts } from "@zoonk/core/schools/diary/diary-schema";
import { toDiary } from "@zoonk/core/schools/diary/to-diary";
import { ClassDiary } from "@zoonk/print/documents/class-diary";
import { getPaper } from "@zoonk/utils/paper-size";

/** Each document of a class diary, as its place prints it. */
export function DiaryPapers({ facts }: { facts: DiaryFacts }) {
  const { crestUrl, documents, language, place, schoolName } = facts;

  return documents.map((document) => (
    <ClassDiary
      {...toDiary({ document, facts })}
      id={document.id}
      isInSet={documents.length > 1}
      key={document.id}
      lang={language}
      paper={getPaper(place)}
      school={{ crest: crestUrl ?? undefined, name: schoolName }}
    />
  ));
}
