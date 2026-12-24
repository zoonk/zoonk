import SwiftUI
import ZoonkSchoolsAPI

/// Over a school's messages, for whoever writes to families at the school the menu shows: a new one,
/// which starts with the class it's about, and the times a teacher can meet.
struct StartWriting: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    if let school = sessions.here.school, school.writesToFamilies {
      let classes = dependencies.teacher.classes.lists[school.id]

      if classes.value?.classes.isEmpty != true {
        HStack(spacing: 8) {
          writeMenu(classes.value, at: school)
          meetingsButton(at: school)
        }
        .loads(classes, refreshable: false, retriesAFailure: true)
      }
    }
  }

  private func writeMenu(_ list: SchoolClasses?, at school: SchoolHere) -> some View {
    Menu {
      ForEach(list?.classes ?? [], id: \.id) { one in
        Button(one.name) { router.open(NewMessagePage(to: .schoolClass(one.id))) }
      }

      if school.areas["contacts"] == .change {
        Divider()
        Button {
          router.open(NewMessagePage(to: .school(school.id)))
        } label: {
          Label {
            Text(
              "Whole school", tableName: "Teacher",
              comment: "A message went to every family of the school.")
          } icon: {
            Image(systemName: "person.2")
          }
        }
      }
    } label: {
      Label {
        Text(
          "Write", tableName: "Teacher",
          comment: "[button] On the page of messages: writes to families.")
      } icon: {
        Image(systemName: "plus")
      }
    }
    .buttonStyle(.outline)
    .disabled(list == nil)
  }

  private func meetingsButton(at school: SchoolHere) -> some View {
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
    }
    .buttonStyle(.outline)
  }
}

extension SchoolHere {
  /// Whether this person writes to families there.
  var writesToFamilies: Bool {
    keepsRecords && !roles.isEmpty && areas["messages"] == .change
  }
}
