import SwiftUI
import ZoonkSchoolsAPI

/// What's next in a language, with the week's minutes as a ring. It never says what's owed, and the
/// check of where somebody starts never says a score.
struct LanguageCover: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let language: OwnLanguage
  /// What its subject is called, where the page is about more than it.
  var showsName = true
  /// The page's own, since a list makes its rows again as they're scrolled.
  let change: OneChange

  private var student: StudentStore { dependencies.student }
  private var read: Resource<MyLanguage> { student.language[language] }

  var body: some View {
    Group {
      if let seen = read.value {
        cover(seen)
      } else if case .failed = read.state {
        PartNotRead(read: read)
      } else {
        ProgressView().frame(maxWidth: .infinity, minHeight: 224)
      }
    }
    .loads(read, refreshable: false)
  }

  private func cover(_ seen: MyLanguage) -> some View {
    let checks = seen.check == .start
    let title =
      checks
      ? String(
        localized: "Where do you start?", table: "Study",
        comment: "Over a short check of how much of a language a student knows already.")
      : seen.lesson?.title
        ?? String(
          localized: "Your first lesson is on its way", table: "Study",
          comment: "A language's first lesson is being written.")

    return SchoolCover(
      .topic(seen.lesson?.picture, kind: .talk), title: title,
      line: showsName ? language.name : nil,
      ground: .language, failure: change.problem.map { _ in NotSavedLine.words }
    ) {
      if checks {
        check(seen, asksFirst: true)
      } else {
        if let lesson = seen.lesson { start(lesson, in: seen) }
        if seen.due > 0 {
          BusyButton(isBusy: change.running == "words") {
            review(opensLesson: false, lesson: nil)
          } label: {
            Text(
              "Review words", tableName: "Study",
              comment: "On a button. Goes over the words of a language that come back today.")
          }
          .buttonStyle(.outline)
          .onCover()
        }
        if seen.check == .offer { check(seen, asksFirst: false) }
      }
    } chip: {
      if seen.week.target > 0 || seen.week.minutes > 0 { WeekRing(week: seen.week) }
    }
  }

  /// A few words that come back are asked first, and then the lesson opens by itself.
  private func start(_ lesson: MyLanguage.LessonPayload, in seen: MyLanguage) -> some View {
    BusyButton(isBusy: change.running == "start") {
      if seen.due > 0 {
        review(opensLesson: true, lesson: lesson.id)
      } else {
        open(lesson.id)
      }
    } label: {
      if lesson.review {
        Text(
          "Practice again", tableName: "Study",
          comment:
            "On a button. Opens a lesson of a language once more, while the next one isn't written."
        )
      } else {
        StartLabel()
      }
    }
    .buttonStyle(.mainAction)
  }

  @ViewBuilder private func check(_ seen: MyLanguage, asksFirst: Bool) -> some View {
    let button = BusyButton(isBusy: change.running == "check") {
      let student = student
      change.run("check", language) {
        await student.checkStart(language, nil, key: $0)
      } then: { question in
        if let question {
          router.open(
            LanguageCheckPage(
              language: language, targetLanguage: seen.targetLanguage, first: question))
        } else {
          Task { await read.refresh() }
        }
      }
    } label: {
      if asksFirst {
        Text(
          "Find where to start", tableName: "Study",
          comment: "On a button. A short check of how much of a language a student knows already.")
      } else {
        Text(
          "I know some \(Locale.appLanguage.languageName(seen.targetLanguage))", tableName: "Study",
          comment:
            "On a button. A student says they know some of a language, and takes a short check. %@ is the language."
        )
      }
    }

    if asksFirst {
      button.buttonStyle(.mainAction)
    } else {
      button.buttonStyle(.outline).onCover()
    }
  }

  private func open(_ lessonID: String) {
    let (student, lesson) = (
      student,
      UnopenedLesson(
        classSubjectID: language.classSubjectID, courseID: language.courseID, lessonID: lessonID)
    )
    change.run("start", lesson) {
      await student.openLesson(lesson, key: $0)
    } then: {
      router.open(SchoolLesson(assignmentID: $0))
    }
  }

  private func review(opensLesson: Bool, lesson: String?) {
    let student = student
    change.run(opensLesson ? "start" : "words", [language.courseID, lesson]) {
      await student.reviewWords(language, nil, opensLesson: opensLesson, key: $0)
    } then: { answer in
      if let word = answer.question {
        router.open(LanguageWordsPage(language: language, first: word, lessonID: lesson))
      } else if let lesson {
        open(lesson)
      } else {
        Task { await read.refresh() }
      }
    }
  }
}

/// How much of the week's minutes, which a check closes. A class with no goal has the minutes alone.
private struct WeekRing: View {
  let week: MyLanguage.WeekPayload

  var body: some View {
    HStack(spacing: 8) {
      if week.target == 0 {
        Text(
          "\(week.minutes) min", tableName: "Study",
          comment: "How many minutes a student practiced a language this week.")
      } else {
        if week.minutes >= week.target {
          Image(systemName: "checkmark")
            .fontWeight(.semibold)
            .foregroundStyle(.success)
            .accessibilityLabel(
              Text(
                "Done", tableName: "Look",
                comment: "[completion-status] Said after the name of what's finished."))
        } else {
          Text(
            "\(week.minutes) of \(week.target) min", tableName: "Study",
            comment:
              "How many minutes a student practiced a language this week, of what their class does in one, such as “12 of 20 min”."
          )
        }
        ShareRing(share: Double(week.minutes) / Double(week.target), size: 24)
      }
    }
    .typeStyle(.rowTitle.monospacedDigit())
  }
}
