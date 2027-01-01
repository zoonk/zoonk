import SwiftUI
import ZoonkSchoolsAPI

/// One of a student's own subjects, by its id in their class, with its name drawn at once.
struct SubjectPage: SchoolPage {
  let classSubjectID: String
  let name: String

  var failureScreen: FailureScreen { .subjects }
  var screen: some View { SubjectScreen(page: self) }
}

/// What's now in it, where they are in its course, and what they already had.
private struct SubjectScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var opener = ItemOpener()
  @State private var certificate = OneChange()
  @State private var languageChange = OneChange()

  let page: SubjectPage

  var body: some View {
    OwnPage(page.name, dependencies.student.subject[page.classSubjectID]) { subject in
      let earlier = subject.topics.filter { $0.place == .earlier }
      let near = subject.topics.filter { $0.place != .earlier }

      if let course = subject.finishedCourseId {
        OwnCertificateDoor(
          opening: certificate, classSubjectID: page.classSubjectID, courseID: course)
      }

      StudentNow(
        day: subject.day, languages: subject.languages,
        today: schoolToday(subject.today, dependencies),
        hasBegun: !subject.work.isEmpty || subject.topics.contains { $0.place != .ahead },
        isSubject: true, opener: opener, languageChange: languageChange
      ) {
        EmptyView()
      } after: {
        ForEach(near, id: \.id) { door($0, in: subject) }
        if !subject.work.isEmpty {
          Door(String(localized: HandedInPage.title), kind: .theirWork) {
            router.open(HandedInPage(classSubjectID: page.classSubjectID))
          }
        }
      }

      if !earlier.isEmpty {
        Section {
          Doors { ForEach(earlier, id: \.id) { door($0, in: subject) } }
            .listBlock()
        } header: {
          SectionTitle(
            Text(
              "Earlier", tableName: "Study",
              comment: "Above the topics a student already had in a subject."))
        }
      }
    }
    .detailLayout()
    .onVisitEnd {
      opener.leave()
      certificate.leave()
      languageChange.leave()
    }
  }

  @ViewBuilder
  private func door(_ topic: SchoolSchemas.SubjectTopic, in subject: OwnSubjectPage) -> some View {
    let art = Art.own(subject.subject, picture: topic.picture, languages: subject.languages)
    let count = topic.lessons.count

    if topic.place == .ahead {
      ComesLater(title: topic.title, art: art)
    } else {
      Door(
        topic.title, art: art, isDone: topic.done == count,
        progress: .init(
          share: Double(topic.done) / Double(max(count, 1)),
          label: String(
            localized: "\(topic.done) of \(count) done", table: "Study",
            comment: "Said by a screen reader after a topic's name: how many of its lessons."))
      ) {
        router.open(
          TopicPage(
            classSubjectID: page.classSubjectID, topicID: topic.id, title: topic.title))
      }
    }
  }
}

/// One topic of a student's course: its lessons to do over, to do next, or for later.
struct TopicPage: SchoolPage {
  let classSubjectID: String
  let topicID: String
  let title: String

  var failureScreen: FailureScreen { .subjects }
  var screen: some View { TopicScreen(page: self) }
}

private struct TopicScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opener = ItemOpener()

  let page: TopicPage

  var body: some View {
    OwnPage(page.title, dependencies.student.subject[page.classSubjectID]) { subject in
      Section {
        Doors {
          ForEach(subject.topics.first { $0.id == page.topicID }?.lessons ?? [], id: \.key) {
            door($0, in: subject)
          }
        }
        .listBlock()
      }
      if opener.failed { Section { NotSavedLine().listBlock() } }
    }
    .detailLayout()
    .onVisitEnd { opener.leave() }
  }

  @ViewBuilder
  private func door(_ lesson: SchoolSchemas.SubjectLesson, in subject: OwnSubjectPage) -> some View
  {
    if let item = lesson.item?.value1 {
      ItemDoor(
        item: item, languages: subject.languages, opener: opener, title: lesson.title,
        line: lesson.state == .next
          ? String(
            localized: "Next", table: "Study",
            comment: "[navigation-action] The lesson a student does next.") : nil,
        isDone: lesson.state == .done)
    } else {
      ComesLater(
        title: lesson.title,
        art: .own(subject.subject, picture: lesson.picture, languages: subject.languages))
    }
  }
}

/// What a student handed in that isn't a lesson of the course, newest first.
struct HandedInPage: SchoolPage {
  static let title = LocalizedStringResource(
    "Your work", table: "Study", comment: "What a student handed in, in one subject.")

  let classSubjectID: String

  var failureScreen: FailureScreen { .subjects }
  var screen: some View { HandedInScreen(page: self) }
}

private struct HandedInScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opener = ItemOpener()

  let page: HandedInPage

  var body: some View {
    OwnPage(
      String(localized: HandedInPage.title), dependencies.student.subject[page.classSubjectID]
    ) { subject in
      Section {
        Doors {
          ForEach(subject.work, id: \.key) { item in
            ItemDoor(
              item: item, languages: subject.languages, opener: opener,
              line: item.isAgain
                ? String(
                  localized: "Try again", table: "Study",
                  comment: "Takes a test they already handed in once more.") : nil,
              isDone: !item.isAgain)
          }
        }
        .listBlock()
      }
    }
    .detailLayout()
    .onVisitEnd { opener.leave() }
  }
}

/// In color and with no card behind it: what looks pressable is, and what they haven't reached isn't.
private struct ComesLater: View {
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
    .accessibilityValue(
      Text(
        "Comes later", tableName: "Study",
        comment:
          "Said by a screen reader after the name of a lesson a student hasn't reached yet."))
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
