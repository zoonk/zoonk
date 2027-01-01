import SwiftUI
import ZoonkSchoolsAPI

/// Beside a school's messages, for whoever writes to families at the school the menu shows: a new one,
/// which starts with whom it's for, and the times a teacher can meet.
struct StartWriting: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    if let school = sessions.here.school, school.keepsRecords, !school.roles.isEmpty,
      school.areas["messages"] == .change
    {
      let classes = dependencies.teacher.classes.lists[school.id]

      if classes.value?.classes.isEmpty != true {
        HStack(spacing: 8) {
          Button {
            router.open(MeetingsPage(schoolID: school.id))
          } label: {
            Label {
              Text(
                "Meetings", tableName: "Teacher",
                comment: "[families] When a teacher meets students' families, one after another.")
            } icon: {
              Image(systemName: "calendar.badge.clock")
            }
            .labelStyle(.iconOnly)
          }
          .buttonStyle(.outline.icon)

          Button {
            router.open(WhoIsItForPage(schoolID: school.id))
          } label: {
            Label {
              Text(
                "Write", tableName: "Teacher",
                comment: "On the page of messages: writes to families.")
            } icon: {
              Image(systemName: "pencil")
            }
          }
          .buttonStyle(.outline)
        }
        .loads(classes, refreshable: false, retriesAFailure: true)
      }
    }
  }
}

/// The first thing writing asks: a name, a class, the whole school, or one of the last people they wrote
/// with.
struct WhoIsItForPage: SchoolPage {
  let schoolID: String

  var failureScreen: FailureScreen { .messages }
  var screen: some View { WhoIsItForScreen(schoolID: schoolID) }
}

private struct WhoIsItForScreen: View {
  /// Each class is read to find a name in it, so a whole school's is found by its class.
  private static let mostClassesToSearch = 12
  private static let fewestLetters = 2
  private static let mostRecent = 4

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router
  @Environment(\.stacksContent) private var isStacked
  @State private var typed = ""

  let schoolID: String

  private let title = LocalizedStringResource(
    "Which families?", table: "Teacher", comment: "The first thing a new message to families asks.")

  private struct Found: Identifiable {
    let classID: String
    let className: String
    let student: MessageRecipients.StudentsPayloadPayload
    var id: String { student.personId }
  }

  var body: some View {
    let classes = dependencies.teacher.classes.lists[schoolID]
    let list = classes.value?.classes ?? []
    let searches = list.count <= Self.mostClassesToSearch
    let asked = typed.trimmingCharacters(in: .whitespaces)
    let isLooking = searches && asked.count >= Self.fewestLetters
    let reads = isLooking ? list.map { dependencies.teacher.writing.recipients[$0.id] } : []

    ZoonkList {
      Section {
        PageHeader(title)
        if searches {
          SearchField(
            prompt: Text(
              "A name", tableName: "Teacher",
              comment: "The field where a teacher types whose family a message is for."),
            typed: $typed
          )
          .listBlock()
        }
      }

      if isLooking {
        found(
          asked, in: zip(list, reads).map { ($0.id, $0.name, $1.value) },
          isDone: reads.allSatisfy { $0.value != nil || $0.lastReadFailed })
      } else {
        Section { circles(list).listBlock() }
        recent
      }
    }
    .barTitleAfterHero(String(localized: title))
    .loads([classes, dependencies.talks.talks] + reads)
  }

  @ViewBuilder private func found(
    _ asked: String, in classes: [(id: String, name: String, read: MessageRecipients?)],
    isDone: Bool
  ) -> some View {
    let people = classes.flatMap { one in
      (one.read?.students ?? []).filter { student in
        ([student.name] + student.adults).contains { $0.localizedStandardContains(asked) }
      }.map { Found(classID: one.id, className: one.name, student: $0) }
    }

    Section {
      ForEach(people) { person in
        Button {
          router.open(
            NewMessagePage(to: .schoolClass(person.classID), personID: person.student.personId))
        } label: {
          ListRow(
            String(
              localized: "\(person.student.name)’s family", table: "Teacher",
              comment: "A student whose family somebody writes to."),
            description: Text(
              verbatim: (person.student.adults + [person.className]).joined(separator: ", "))
          ) {
            PersonFace(
              person: FacePerson(id: person.student.personId, name: person.student.name), size: 44)
          }
          .disclosureChevron()
        }
        .tint(.primary)
      }

      if people.isEmpty {
        if isDone {
          Text(
            "Nobody found", tableName: "Teacher",
            comment: "A search by a student's or a parent's name."
          )
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
          .listBlock()
        } else {
          ProgressView().frame(maxWidth: .infinity, minHeight: 80).listBlock()
        }
      }
    }
  }

  private func circles(_ classes: [SchoolClasses.ClassesPayloadPayload]) -> some View {
    let school = sessions.current?.who.schools.first { $0.id == schoolID }

    return LazyVGrid(columns: [GridItem(.adaptive(minimum: 80), spacing: 8)], spacing: 20) {
      ForEach(classes, id: \.id) { one in
        Button {
          router.open(NewMessagePage(to: .schoolClass(one.id)))
        } label: {
          ClassCircle(name: one.name, size: 72)
        }
        .buttonStyle(.press)
      }

      if let school, school.areas["contacts"] == .change {
        Button {
          router.open(NewMessagePage(to: .school(school.id)))
        } label: {
          SchoolCrest(school, size: 72)
        }
        .buttonStyle(.press)
        .accessibilityLabel(
          Text(
            "Whole school", tableName: "Teacher",
            comment: "A message went to every family of the school."))
      }
    }
  }

  /// The last people they wrote with.
  @ViewBuilder private var recent: some View {
    let talks = (dependencies.talks.talks.value ?? []).filter {
      $0.schoolId == schoolID && $0.name != nil && $0.withId != nil
    }
    var seen: Set<String> = []
    let people = talks.filter { seen.insert($0.withId ?? "").inserted }.prefix(Self.mostRecent)

    if !people.isEmpty {
      Section {
        ForEach(people, id: \.id) { talk in
          Button {
            router.open(TalkPage(deliveryID: talk.id))
          } label: {
            ListRow(talk.who) {
              PersonFace(
                person: FacePerson(id: talk.withId ?? talk.id, name: talk.name ?? ""), size: 44)
            }
            .disclosureChevron()
          }
          .tint(.primary)
        }
      }
    }
  }
}
