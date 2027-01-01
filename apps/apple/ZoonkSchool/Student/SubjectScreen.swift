import SwiftUI
import ZoonkSchoolsAPI

/// One of a student's own subjects, by its id in their class, with its name drawn at once.
struct SubjectPage: SchoolPage {
  let classSubjectID: String
  let name: String

  var failureScreen: FailureScreen { .subjects }
  var screen: some View { SubjectScreen(page: self) }
}

/// The course in its own order, then whatever else the teacher gave in this subject. A language
/// starts with its own cover.
private struct SubjectScreen: View {
  private typealias Lesson = OwnSubjectPage.UnitsPayloadPayload.LessonsPayloadPayload

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opener = ItemOpener()
  @State private var certificate = OneChange()
  @State private var languageChange = OneChange()

  let page: SubjectPage

  var body: some View {
    OwnPage(page.name, dependencies.student.subject[page.classSubjectID]) { subject in
      if let course = subject.finishedCourseId {
        OwnCertificateDoor(
          opening: certificate, classSubjectID: page.classSubjectID, courseID: course)
      }

      if let course = subject.speakingCourseId {
        Section {
          CoverShelf {
            LanguageCover(
              language: OwnLanguage(
                classSubjectID: page.classSubjectID, courseID: course, name: page.name),
              showsName: false, change: languageChange)
          }
          .listBlock()
        }
      }

      ForEach(subject.units, id: \.id) { unit in
        Section {
          Doors {
            ForEach(unit.lessons, id: \.key) { door($0, in: subject) }
          }
          .listBlock()
        } header: {
          SectionTitle(Text(withSigns: unit.title))
        }
      }

      if !subject.others.isEmpty {
        Section {
          Doors {
            ForEach(subject.others, id: \.key) { other in
              ItemDoor(
                item: other.item, languages: subject.languages, opener: opener,
                line: other.isAgain
                  ? String(
                    localized: "Try again", table: "Study",
                    comment: "Takes a test they already handed in once more.") : nil,
                isDone: other.isDone && !other.isAgain)
            }
          }
          .listBlock()
        } header: {
          SectionTitle(Text("From your teacher", tableName: "Study"))
        }
      }

      if opener.failed { Section { NotSavedLine().listBlock() } }
    }
    .detailLayout()
    .onVisitEnd {
      opener.leave()
      certificate.leave()
      languageChange.leave()
    }
  }

  @ViewBuilder
  private func door(_ lesson: Lesson, in subject: OwnSubjectPage) -> some View {
    if let item = lesson.item?.value1 {
      ItemDoor(
        item: item, languages: subject.languages, opener: opener, title: lesson.title,
        line: lesson.state == .next
          ? String(
            localized: "Next", table: "Study",
            comment: "[navigation-action] The lesson a student does next.") : nil,
        isDone: lesson.state == .done)
    } else {
      LessonAhead(
        title: lesson.title,
        art: .own(subject.subject, picture: lesson.picture, languages: subject.languages))
    }
  }
}

/// In color and with no card behind it: what looks pressable is, and what the class hasn't reached
/// isn't.
private struct LessonAhead: View {
  let title: String
  let art: Art

  var body: some View {
    VStack(spacing: 12) {
      ArtView(art: art, side: 64)
      Text(withSigns: title)
        .typeStyle(.note.weight(.medium))
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 16)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityElement(children: .combine)
    .accessibilityValue(Text("Your class isn’t there yet", tableName: "Study"))
  }
}

extension OwnSubjectPage.OthersPayloadPayload {
  /// The same thing to do, as the day has it.
  fileprivate var item: StudentItem {
    StudentItem(
      dueOn: dueOn, hasWords: hasWords, isAgain: isAgain, isMissed: isMissed, isOpen: isOpen,
      isStarted: isStarted, key: key, kind: kind, minutes: minutes, opens: opensHere,
      opensOn: opensOn, picture: picture, subject: subject, title: title)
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
private struct OwnCertificateDoor: View {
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
      VStack(alignment: .leading, spacing: 8) {
        Doors {
          Door(
            String(localized: "Your certificate", table: "Study"), kind: .reportCard,
            isBusy: opening.running != nil, open: open)
        }
        if opening.problem != nil { NotSavedLine() }
      }
      .listBlock()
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
