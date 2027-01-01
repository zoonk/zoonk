import SwiftUI

/// Main's Library lesson page: its first screen, what it teaches and where the course places it,
/// before the lesson starts.
struct CatalogLessonView: View {
  @Environment(CourseCatalogStore.self) private var catalog

  let lesson: LessonReference

  var body: some View {
    let resource = catalog.lesson(lesson.key)
    // The chapter page that opened this lesson read both already.
    let chapter = catalog.chapter(lesson.chapter.key)
    let course = catalog.course(id: lesson.chapter.courseID)

    Group {
      switch resource.state {
      case .idle, .loading, .empty:
        PageLoading()
      case .loaded(let value):
        CatalogLessonList(
          lesson: lesson, value: value, subject: course.value?.course.subject,
          chapterLessons: chapter.value?.lessons.sorted { $0.position < $1.position } ?? []
        )
        .onAppear {
          UsageAnalytics.track(.publicPageViewed(contentID: lesson.id, page: .lesson))
        }
      case .failed(let failure):
        CatalogFailureRecoveryView(context: .lesson, failure: failure) {
          await resource.refresh()
        }
      }
    }
    .loads(resource, chapter, course)
    .toolbar {
      CatalogShareItem(title: lesson.title, url: shareURL)
    }
  }

  private var shareURL: URL? {
    guard catalog.lesson(lesson.key).value != nil,
      let slug = catalog.chapter(lesson.chapter.key).value?.lessons
        .first(where: { $0.id == lesson.id })?.slug
    else { return nil }

    return catalog.course(id: lesson.chapter.courseID).value?
      .shareURL(chapterID: lesson.chapter.id)?.appending(path: "l/\(slug)")
  }
}

private struct CatalogLessonList: View {
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var session

  let lesson: LessonReference
  let value: CatalogLesson
  let subject: CourseCategory?
  let chapterLessons: [CourseLesson]

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 12) {
          Label {
            Text(lesson.chapter.courseTitle)
          } icon: {
            SubjectGlyph(subject: subject)
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)

          HeroTitle(value.title)

          if !value.description.isEmpty {
            Text(value.description)
              .typeStyle(.lead)
              .foregroundStyle(.mutedForeground)
          }

          if case .text(let text) = value.firstScreen {
            LessonTextBlocks(text)
              .typeStyle(.section.weight(.regular))
          }
        }
      }

      if case .choice(let screen) = value.firstScreen {
        Section {
          CatalogFirstQuestion(lessonID: value.id, screen: screen)
            .pageStart()
        }
      } else {
        Section {
          Button {
            router.open(.lesson(lessonId: value.id, fromCatalog: true))
          } label: {
            Group {
              if value.firstScreen == nil {
                Text(
                  "Start this lesson", tableName: "Courses", comment: "Starts an unwritten lesson")
              } else {
                Text("Start the lesson", tableName: "Courses", comment: "Starts the lesson")
              }
            }
            .frame(maxWidth: .infinity)
          }
          // main-action-in-page -- A public lesson's page, whose bar shows once this scrolled away.
          .buttonStyle(.mainAction)
          .controlSize(.large)
          .pageStart()
          .layoutFillsCell()
        } footer: {
          if session.state.isSignedOut {
            SectionFooter {
              Text(
                "No account needed.", tableName: "Courses",
                comment: "Under a lesson's start button for someone who isn't signed in")
            }
          }
        }
        .listRowBackground(Color.clear)
      }

      // Folded, as on main: an idea can answer the first question.
      if let ideas = value.summary?.ideas.map(\.text) {
        Section {
          DisclosureGroup {
            ForEach(ideas, id: \.self) { idea in CheckLine { LessonRichText(idea) } }
          } label: {
            Text(
              "What you’ll learn", tableName: "Courses",
              comment: "Header of what a lesson teaches")
          }
        }
      }

      LessonPlanDay(lesson: lesson, chapterLessons: chapterLessons)
    }
    .pageGoalSwitch()
    .pinnedStart {
      StartCourseButton(courseID: lesson.chapter.courseID, chapterID: lesson.startChapterID)
    }
  }
}

/// Main's chapter fold and closing: the chapter's other lessons, then the way into a plan.
private struct LessonPlanDay: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let lesson: LessonReference
  let chapterLessons: [CourseLesson]

  /// The learner's goal that follows this course: its lessons say what its page says, never a new
  /// plan.
  private var goal: LearnerGoal? {
    learner.summary.value?.goals.first { $0.opens(for: lesson.chapter.courseID) }
  }

  var body: some View {
    if !chapterLessons.isEmpty {
      let minutes = chapterLessons.reduce(0) { $0 + $1.estimatedMinutes }

      Section {
        DisclosureGroup {
          ForEach(chapterLessons) { item in
            let row = Text(item.displayTitle())
              .layoutPart(.label)

            if item.id == lesson.id {
              row.currentRow()
            } else {
              RowLink(
                value: CourseDestination.lesson(
                  LessonReference(
                    chapter: lesson.chapter, chapterNumber: lesson.chapterNumber, id: item.id,
                    title: item.displayTitle()))
              ) {
                row
              }
            }
          }
        } label: {
          LabeledContent {
            Text(
              "\(chapterLessons.count) lessons\u{00A0}· \(studyDuration(minutes: minutes))",
              tableName: "Courses", comment: "How many lessons a chapter has, and how long"
            )
            .layoutPart(.value)
          } label: {
            Text(
              "Lessons in \(lesson.chapter.title)", tableName: "Courses",
              comment: "Folds the lessons of a lesson's chapter; the argument is the chapter's name"
            )
            .layoutPart(.label)
          }
        }
      }
    }

    CatalogClosing(title: closingTitle) {
      if goal == nil {
        PlanLine(start: lesson.startChapterID == nil ? .course : .chapter)
      }
    } start: {
      CatalogStartActions(
        courseID: lesson.chapter.courseID, chapterID: lesson.startChapterID,
        tryLessonID: nil, planStyle: .outline)
    }
  }

  private var closingTitle: Text {
    if goal != nil {
      Text(
        "Your plan follows this course", tableName: "Courses",
        comment: "A course page's last call for a learner whose goal follows the course")
    } else {
      Text(
        "Keep going with \(lesson.chapter.courseTitle)", tableName: "Courses",
        comment:
          "Heads the way into a plan on a lesson's Library page; the argument is the course")
    }
  }
}

extension LessonReference {
  /// The chapter a plan from this lesson's page starts at; nil for the whole course.
  fileprivate var startChapterID: String? {
    (chapterNumber ?? 1) > 1 ? chapter.id : nil
  }
}
