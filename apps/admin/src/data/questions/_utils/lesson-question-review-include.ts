const goalSelect = { select: { kind: true, title: true } } as const;
const courseSelect = { select: { id: true, title: true } } as const;

/** Each thread kind keeps what it was asked about in its own relation. */
export const lessonQuestionReviewInclude = {
  goal: goalSelect,
  thread: {
    select: {
      chapter: { select: { homeCourse: courseSelect, title: true } },
      goal: goalSelect,
      itemId: true,
      kind: true,
      languageConversation: { select: { titleSnapshot: true } },
      libraryLesson: {
        select: {
          homeChapter: { select: { homeCourse: courseSelect, title: true } },
          id: true,
          title: true,
        },
      },
      mockExam: { select: { goal: goalSelect } },
      subjectGoal: goalSelect,
      user: { select: { email: true, id: true, name: true, username: true } },
    },
  },
} as const;
