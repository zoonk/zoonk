import SwiftUI

struct TryLessonSection: View {
  @Environment(CourseCatalogStore.self) private var catalog

  let lesson: CatalogTryLesson
  let beside: Bool
  var lessonTitle: String?

  static var title: Text {
    Text(
      "Try a lesson", tableName: "Courses",
      comment: "A shortcut or heading for the lesson to try on this page")
  }

  private var position: Text {
    Text(
      "\(lessonTitle ?? lesson.chapterTitle)\u{00A0}· lesson \(lesson.number.formatted(.number.locale(.appLanguage)))",
      tableName: "Courses",
      comment: "The chapter and the lesson's number in it")
  }

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 16) {
        if beside, catalog.lessonStarted(id: lesson.lessonId).value != true {
          ChipRow(chip: Chip(Self.title), position: position)
        } else {
          position.typeStyle(.data).foregroundStyle(.mutedForeground)
        }

        CatalogFirstQuestion(lessonID: lesson.lessonId, screen: lesson.screen, secondary: true)
      }
      .padding(16)
      .panel()
      .layoutBlock(.card)
      .id(lesson.lessonId)
    }
  }
}

struct CatalogFirstQuestion: View {
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(AppRouter.self) private var router
  @Environment(CourseCatalogStore.self) private var catalog
  @Environment(SessionStore.self) private var session

  let lessonID: String
  let screen: CatalogLesson.Question
  var secondary = false

  var body: some View {
    let progress = catalog.lessonStarted(id: lessonID)
    VStack(alignment: .leading, spacing: 16) {
      if progress.value == true {
        Text(
          "You’ve started this lesson. It picks up where you left off.", tableName: "Courses",
          comment: "In place of a lesson's opening question once an answer is saved"
        )
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)

        if secondary {
          continueLesson.buttonStyle(.outline)
        } else {
          // main-action-in-page -- A public lesson's page, whose bar shows once this scrolled away.
          continueLesson.buttonStyle(.mainAction)
        }
      } else {
        question
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .loads(isCovered ? [] : [progress], refreshable: false, retriesAFailure: true)
  }

  private var continueLesson: some View {
    Button {
      router.open(.lesson(lessonId: lessonID, fromCatalog: true))
    } label: {
      Text(
        "Continue the lesson", tableName: "Courses",
        comment: "Opens a lesson at the learner's saved place")
    }
    .layoutTarget("lesson:\(lessonID)")
    .controlSize(.large)
  }

  @ViewBuilder
  private var question: some View {
    if !secondary {
      if screen.guess {
        Chip(
          Text(
            "Just a guess, it doesn’t count", tableName: "Courses",
            comment:
              "Over a lesson's first question on its Library page, which the learner answers before being taught: it's only a guess, and a guess never earns or loses points."
          ), systemImage: "dice")
      } else {
        Chip(
          Text("Quick question", tableName: "Courses", comment: "Over a lesson's first question"),
          systemImage: "sparkles")
      }
    }

    if let context = catalogText(screen.context) {
      LessonTextBlocks(context)
        .foregroundStyle(.mutedForeground)
    }

    LessonTextBlocks(screen.question)
      .typeStyle(.section)
      .layoutBlock(.heading, text: Text(verbatim: screen.question))
      .accessibilityAddTraits(.isHeader)

    LessonOptionList(
      options: screen.options.map { LessonOption(id: $0.id, text: $0.text) },
      selectedId: nil, isChecked: false, isLocked: false
    ) { optionID in
      UsageAnalytics.track(.hookAnswered(lessonID: lessonID))
      router.open(.lesson(lessonId: lessonID, fromCatalog: true, firstAnswer: optionID))
    }

    Label {
      Text(startNote)
    } icon: {
      Image(systemName: "play.circle").accessibilityHidden(true)
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }

  private var startNote: String {
    let note = String(
      localized: "Your answer starts the lesson.", table: "Courses",
      comment: "Under the choices on a lesson's first question")
    guard !secondary, session.state.isSignedOut else { return note }
    let visitor = String(
      localized: "No account needed.", table: "Courses",
      comment: "Under a lesson's start button for someone who isn't signed in")
    return [note, visitor].joinedSentences()
  }
}
