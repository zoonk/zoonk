import SwiftUI
import ZoonkSchoolsAPI

/// Beside a school's messages, for whoever writes to families at the school the menu shows: a new one,
/// which starts with whom it's for, and the times a teacher can meet. Anybody else writes about a child
/// of theirs.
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
            WriteLabel()
          }
          .buttonStyle(.outline)
        }
        .loads(classes, refreshable: false, retriesAFailure: true)
      }
    } else {
      WriteToSchool()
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
  private static let mostRecent = 4

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router
  @State private var typed = ""
  @State private var found: Resource<FoundPeople>?

  let schoolID: String

  private let title = LocalizedStringResource(
    "Which families?", table: "Teacher", comment: "The first thing a new message to families asks.")

  private var words: String { typed.trimmingCharacters(in: .whitespaces) }
  private var isSearching: Bool { StudentSearch.asks(words) }

  var body: some View {
    let classes = dependencies.teacher.classes.lists[schoolID]

    ZoonkList {
      Section {
        PageHeader(title)
        SearchField(
          prompt: Text(
            "A name", tableName: "Teacher",
            comment: "The field where a teacher types whose family a message is for."),
          typed: $typed
        )
        .listBlock()
      }

      if isSearching {
        Section { people(found) }
      } else {
        Section { circles(classes.value?.classes ?? []).listBlock() }
        recent
      }
    }
    .barTitleAfterHero(String(localized: title))
    .looksForStudents(words, at: schoolID, found: $found)
    .loads([classes, dependencies.talks.talks])
  }

  @ViewBuilder private func people(_ read: Resource<FoundPeople>?) -> some View {
    if let read, read.lastReadFailed, read.value == nil {
      PartNotRead(read: read).listBlock()
    } else if let found = read?.value {
      ForEach(found.students, id: \.id) { student in
        FoundStudentRow(
          student: student,
          title: String(
            localized: "\(student.name)’s family", table: "Teacher",
            comment: "A student whose family somebody writes to.")
        ) {
          router.open(
            NewMessagePage(to: .schoolClass(student.classes[0].id), personID: student.id))
        }
      }

      if found.students.isEmpty {
        Text(
          "Nobody found", tableName: "Teacher",
          comment: "A search by a student's or a parent's name."
        )
        .typeStyle(.reading)
        .foregroundStyle(.mutedForeground)
        .listBlock()
      }
    } else {
      ProgressView().frame(maxWidth: .infinity, minHeight: 80).listBlock()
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
