import SwiftUI
import ZoonkSchoolsAPI

/// One of a student's own subjects, by its id in their class, with its name drawn at once.
struct SubjectPage: SchoolPage {
  let classSubjectID: String
  let name: String

  var failureScreen: FailureScreen { .subjects }
  var screen: some View { SubjectScreen(page: self) }
}

/// The course in its own order, then whatever else the teacher gave in this subject.
private struct SubjectScreen: View {
  private typealias Lesson = OwnSubjectPage.UnitsPayloadPayload.LessonsPayloadPayload

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opener = ItemOpener()
  @State private var certificate = OneChange()

  let page: SubjectPage

  var body: some View {
    OwnPage(page.name, dependencies.student.subject[page.classSubjectID]) { subject in
      if let course = subject.finishedCourseId {
        OwnCertificateRow(
          opening: certificate, classSubjectID: page.classSubjectID, courseID: course)
      }

      ForEach(subject.units, id: \.id) { unit in
        Section {
          ForEach(unit.lessons, id: \.key) { row($0) }
        } header: {
          SectionTitle(Text(withSigns: unit.title))
        }
      }

      if !subject.others.isEmpty {
        Section {
          ForEach(subject.others, id: \.key) { other in
            ItemRow(
              item: other.item, opener: opener,
              end: other.isAgain ? String(localized: "Try again", table: "Study") : nil
            ) {
              if other.isDone { FinishedMark() } else { StatusMark(status: .todo) }
            }
          }
        } header: {
          SectionTitle(Text("From your teacher", tableName: "Study"))
        }
      }
    }
    .detailLayout()
    .onVisitEnd {
      opener.leave()
      certificate.leave()
    }
  }

  @ViewBuilder
  private func row(_ lesson: Lesson) -> some View {
    if let item = lesson.item?.value1 {
      ItemRow(item: item, title: lesson.title, opener: opener) {
        switch lesson.state {
        case .done: FinishedMark()
        case .next:
          StatusMark(status: .next)
            .named(
              Text(
                "Next", tableName: "Study",
                comment: "[navigation-action] The lesson a student does next."))
        case .ahead, .open, .unrecognized: StatusMark(status: .todo)
        }
      }
    } else {
      ListRow(Text(withSigns: lesson.title).foregroundStyle(.mutedForeground)) {
        StatusMark(status: .todo)
          .named(Text("Your class isn’t there yet", tableName: "Study"))
      }
    }
  }
}

/// A lesson or a test the student has finished.
private struct FinishedMark: View {
  var body: some View {
    StatusMark(status: .done)
      .named(
        Text(
          "Finished", tableName: "Study",
          comment: "A lesson or a test the student has finished."))
  }
}

extension View {
  /// Says a drawn mark to VoiceOver.
  fileprivate func named(_ name: Text) -> some View {
    accessibilityHidden(false)
      .accessibilityElement()
      .accessibilityLabel(name)
  }
}

extension OwnSubjectPage.OthersPayloadPayload {
  /// The same thing to do, as the day has it.
  fileprivate var item: StudentItem {
    StudentItem(
      dueOn: dueOn, hasWords: hasWords, isAgain: isAgain, isMissed: isMissed, isOpen: isOpen,
      isStarted: isStarted, key: key, kind: kind, minutes: minutes, opens: opensHere,
      opensOn: opensOn,
      subject: subject, title: title)
  }

  private var opensHere: StudentItem.OpensPayload {
    switch opens {
    case .OpenMySubjectOutputOthersItemOpensAssignmentId(let opens):
      .DayItemOpensAssignmentId(.init(assignmentId: opens.assignmentId))
    case .OpenMySubjectOutputOthersItemOpensResultsOf(let opens):
      .DayItemOpensResultsOf(.init(resultsOf: opens.resultsOf))
    case .OpenMySubjectOutputOthersItemOpensClassSubjectIdCourseIdLessonId(let opens):
      .DayItemOpensClassSubjectIdCourseIdLessonId(
        .init(
          classSubjectId: opens.classSubjectId, courseId: opens.courseId,
          lessonId: opens.lessonId))
    }
  }
}

/// On a finished course. It opens the one they have, and gives it when the course's end was missed.
private struct OwnCertificateRow: View {
  private struct Course: Hashable {
    let classSubjectID: String
    let courseID: String
  }

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let opening: OneChange
  let classSubjectID: String
  let courseID: String

  var body: some View {
    Section {
      Button(action: open) {
        ListRow(LocalizedStringResource("Your certificate", table: "Study")) {
          RowSymbol("rosette")
        }
        .disclosureChevron(isBusy: opening.running != nil)
        .paddedAsDividedRow()
      }
      .tint(.primary)
      .padsItselfAsDividedRow()
      .accessibilityBusy(opening.running != nil)

      if opening.problem != nil { NotSavedLine() }
    }
  }

  private func open() {
    let (student, course) = (
      dependencies.student, Course(classSubjectID: classSubjectID, courseID: courseID)
    )

    opening.run("open", course) {
      await student.takeCertificate(
        classSubjectID: course.classSubjectID, courseID: course.courseID, key: $0)
    } then: {
      router.open(CertificatePage(code: $0))
    }
  }
}
