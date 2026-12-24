import SwiftUI

struct ChapterView: View {
  @Environment(CourseCatalogStore.self) private var catalog
  @State private var isFeedbackPresented = false

  let chapter: ChapterReference

  var body: some View {
    let course = catalog.course(id: chapter.courseID)

    Group {
      switch catalog.chapter(chapter.key).state {
      case .idle, .loading:
        PageLoading()
          .accessibilityLabel(
            Text(
              "Loading chapter", tableName: "Courses",
              comment: "Accessibility status while a chapter loads."))
      case .loaded(let detail):
        ChapterLandingList(chapter: chapter, course: course.value, detail: detail)
          .onAppear {
            UsageAnalytics.track(.publicPageViewed(contentID: chapter.id, page: .chapter))
          }
      case .empty:
        ChapterLandingList(
          chapter: chapter, course: course.value, detail: ChapterDetail(chapter: nil, lessons: []))
      case .failed(let failure):
        CatalogFailureRecoveryView(context: .chapter, failure: failure) {
          await catalog.chapter(chapter.key).refresh()
        }
      }
    }
    .loads(catalog.chapter(chapter.key), course)
    .toolbar {
      CatalogShareItem(title: chapter.title, url: shareURL)
      CatalogOptionsMenu(
        label: LocalizedStringResource(
          "Chapter options", table: "Courses", comment: "The chapter page's menu of options"),
        showFeedback: { isFeedbackPresented = true })
    }
    .feedbackSheet(
      isPresented: $isFeedbackPresented,
      context: FeedbackContext(contentID: chapter.id, contentKind: .chapter))
  }

  private var shareURL: URL? {
    guard let detail = catalog.chapter(chapter.key).value?.chapter else { return nil }
    return catalog.course(id: chapter.courseID).value?.course.shareURL(chapterSlug: detail.slug)
  }
}

private struct ChapterLandingList: View {
  let chapter: ChapterReference
  let course: CourseDetail?
  let detail: ChapterDetail

  var body: some View {
    let lessonsBeside =
      detail.chapter?.tryLesson == nil && (detail.chapter?.objectives.isEmpty ?? true)
      && outline.count <= 1
    PaneSplit {
      ZoonkList {
        header(beside: true)
        if !lessonsBeside { lessons }
      }
    } secondary: {
      ZoonkList {
        preview(beside: true)
        if lessonsBeside { lessons }
        learn
        strip
      }
    } single: {
      ZoonkList {
        header(beside: false)
        preview(beside: false)
        lessons
        learn
        strip
        closing
      }
    }
    .pageGoalSwitch()
  }

  private var outline: [CourseChapter] {
    course?.chapters.sorted { $0.position < $1.position } ?? []
  }

  private var index: Int? {
    outline.firstIndex { $0.id == chapter.id }
  }

  private var areas: [String: String]? {
    course?.course.examplePlan?.areaByChapter
  }

  private var hasLesson: Bool {
    !detail.lessons.isEmpty
  }

  /// The course's first chapter, or one whose lessons aren't written yet, starts the course at the
  /// reader's level.
  private var startsHere: Bool {
    hasLesson && (index ?? chapter.position ?? 0) > 0
  }

  @ViewBuilder
  private func preview(beside: Bool) -> some View {
    if let lesson = detail.chapter?.tryLesson {
      TryLessonSection(
        lesson: lesson, beside: beside,
        lessonTitle: detail.lessons.first { $0.id == lesson.lessonId }?.title)
    }
  }

  private func header(beside: Bool) -> some View {
    Section {
      VStack(alignment: .leading, spacing: 12) {
        HeroTitle(chapter.title)

        if let description = catalogText(detail.chapter?.description ?? chapter.description) {
          Text(description)
            .typeStyle(.lead)
            .foregroundStyle(.mutedForeground)
        }

        ChapterStart(
          chapter: chapter, hasLesson: hasLesson, startsHere: startsHere,
          tryLessonID: beside ? nil : detail.chapter?.tryLesson?.lessonId
        )
        .padding(.top, 4)
      }
    }
  }

  @ViewBuilder
  private var strip: some View {
    if let course, let index, outline.count > 1 {
      ChapterStrip(areas: areas, course: course.course, index: index, outline: outline)
    }
  }

  @ViewBuilder
  private var lessons: some View {
    if hasLesson {
      ChapterLessonsSection(
        chapter: chapter, lessons: detail.lessons.sorted { $0.position < $1.position },
        number: index.map { $0 + 1 })
    }
  }

  @ViewBuilder
  private var learn: some View {
    if let objectives = detail.chapter?.objectives, !objectives.isEmpty {
      Section {
        ForEach(objectives, id: \.self) { CheckLine(text: $0) }
      } header: {
        SectionTitle(
          Text(
            "What you’ll learn", tableName: "Courses", comment: "Header of what a chapter teaches"),
          role: .section)
      }
    }
  }

  private var closing: some View {
    CatalogClosing(
      title: startsHere
        ? Text(
          "Start from this chapter", tableName: "Courses",
          comment: "A chapter page's last call, when the plan starts there")
        : Text(
          "Start today, at your level", tableName: "Courses", comment: "A course page's last call")
    ) {
      if startsHere {
        Text(
          "You get a plan from this chapter to the end of the course, a few lessons at a time.",
          tableName: "Courses", comment: "Under a chapter page's last call")
      } else {
        Text(
          "A few quick questions, then your plan and your first lesson.", tableName: "Courses",
          comment: "Under a course page's last call")
      }
    } start: {
      ChapterStart(
        chapter: chapter, hasLesson: hasLesson, startsHere: startsHere, tryLessonID: nil)
    }
  }
}

private struct ChapterStart: View {
  let chapter: ChapterReference
  let hasLesson: Bool
  let startsHere: Bool
  let tryLessonID: String?

  var body: some View {
    CatalogStartActions(
      courseID: chapter.courseID, chapterID: startsHere ? chapter.id : nil,
      tryLessonID: tryLessonID,
      note: hasLesson
        ? nil
        : Text(
          "This chapter’s lessons are prepared when you start.", tableName: "Courses",
          comment: "Under a chapter's start when its lessons aren't written yet"))
  }
}

private struct ChapterStrip: View {
  let areas: [String: String]?
  let course: Course
  let index: Int
  let outline: [CourseChapter]

  var body: some View {
    let here = outline[index]
    let label = areas?[here.id] ?? String(localized: here.level.title(audience: course.audience))
    let start = max(0, min(index, outline.count - 4))

    Section {
      Text(
        "Chapter \((index + 1).formatted(.number.locale(.appLanguage)))\u{00A0}· \(label)",
        tableName: "Courses", comment: "Where a chapter sits in its course, and its level"
      )
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
      .fixedSize(horizontal: false, vertical: true)
      .layoutSectionText()
      .listRowSeparator(.hidden)

      ForEach(outline.dropFirst(start).prefix(4)) { chapter in
        let current = chapter.id == here.id
        let row = ListRow(
          chapter.title,
          description: current
            ? Text(
              "This chapter", tableName: "Courses", comment: "Marks the open chapter in its course")
            : nil
        ) {
          Text(chapter.position + 1, format: .number)
            .typeStyle(.data)
        }

        if current {
          row.currentRow()
        } else {
          RowLink(value: CourseDestination.chapter(ChapterReference((course, chapter)))) {
            row
          }
        }
      }
    } header: {
      SectionTitle(
        Text(
          "Part of \(course.title)", tableName: "Courses",
          comment: "Header of where a chapter sits in its course; the argument is the course's name"
        ), role: .section)
    }
  }
}

private struct ChapterLessonsSection: View {
  let chapter: ChapterReference
  let lessons: [CourseLesson]
  let number: Int?

  var body: some View {
    Section {
      ForEach(Array(lessons.enumerated()), id: \.element.id) { offset, lesson in
        RowLink(
          value: CourseDestination.lesson(
            LessonReference(
              chapter: chapter, chapterNumber: number, id: lesson.id, lessonCount: lessons.count,
              number: offset + 1, title: lesson.displayTitle()))
        ) {
          ListRow(Text(lesson.displayTitle())) {
            Text(offset + 1, format: .number)
              .typeStyle(.data)
          }
        }
      }
    } header: {
      SectionTitle(
        Text("Lessons", tableName: "Courses", comment: "Header of a chapter's lessons"),
        role: .section
      ) {
        let minutes = lessons.reduce(0) { $0 + $1.estimatedMinutes }
        if minutes > 0 {
          Text(catalogDurationText(minutes: minutes))
        }
      }
    }
  }
}
