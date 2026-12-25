const goalSelect = { columns: { kind: true, title: true } } as const;
const courseSelect = { columns: { id: true, title: true } } as const;

export const lessonQuestionReviewInclude = {
  with: {
    goal: goalSelect,
    thread: {
      columns: { itemId: true, kind: true },
      with: {
        chapter: { columns: { title: true }, with: { homeCourse: courseSelect } },
        goal: goalSelect,
        languageConversation: { columns: { titleSnapshot: true } },
        libraryLesson: {
          columns: { id: true, title: true },
          with: { homeChapter: { columns: { title: true }, with: { homeCourse: courseSelect } } },
        },
        mockExam: { columns: {}, with: { goal: goalSelect } },
        subjectGoal: goalSelect,
        user: { columns: { email: true, id: true, name: true, username: true } },
      },
    },
  },
} as const;
