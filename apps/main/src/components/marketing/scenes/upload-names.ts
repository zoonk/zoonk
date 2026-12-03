import { getExtracted } from "next-intl/server";

/** The files a student uploads in the pictures, named in the visitor's language. */
export async function getUploadNames() {
  const t = await getExtracted("marketing");

  const lecture = (number: string) =>
    t({
      description:
        "A file name a student uploads, in your language as people name files (words joined by hyphens), keeping the extension. {number} is the lecture's number, such as 07.",
      message: "lecture-{number}.pptx",
      values: { number },
    });

  return {
    lecture,
    notes: t({
      description:
        "A file name a student uploads, in your language as people name files, keeping the extension: a notes document saved as final more than once.",
      message: "notes-final-FINAL.docx",
    }),
    pastExam: t({
      description:
        "A file name a student uploads, in your language as people name files (words joined by hyphens), keeping the extension: last year's exam.",
      message: "past-exam.pdf",
    }),
    slides: t({
      description:
        "A file name a student uploads, in your language as people name files (words joined by hyphens), keeping the extension: a teacher's lecture slides.",
      message: "lecture-slides.pdf",
    }),
    syllabus: t({
      description:
        "A file name a student uploads, in your language as people name files (words joined by hyphens), keeping the extension: a course's syllabus.",
      message: "syllabus.pdf",
    }),
  };
}
