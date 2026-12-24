import SwiftUI
import ZoonkSchoolsAPI

/// The classes a teacher teaches, or the whole school's by grade, at the school the menu shows.
struct ClassesScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    if let school = sessions.here.school {
      ClassList(read: dependencies.teacher.classes.lists[school.id])
        .id(school.id)
    }
  }
}

private struct ClassList: View {
  @Environment(SchoolRouter.self) private var router

  let read: Resource<SchoolClasses>

  var body: some View {
    Group {
      switch read.state {
      case .loaded(let list) where list.classes.isEmpty:
        StateMessage {
          Label {
            Text("You don’t have a class yet", tableName: "Teacher")
          } icon: {
            Image(systemName: "person.3")
          }
        }
        .barTitleAfterHero(String(localized: SchoolPlace.classes.title))
      case .loaded(let list): PlacePage(.classes) { groups(list) }
      case .failed, .empty:
        TeacherLoadFailure { await read.refresh() }
          .barTitleAfterHero(String(localized: SchoolPlace.classes.title))
      case .idle, .loading:
        PageLoading()
          .barTitleAfterHero(String(localized: SchoolPlace.classes.title))
      }
    }
    .loads(read)
  }

  private func groups(_ list: SchoolClasses) -> some View {
    let yours = String(
      localized: "Your classes", table: "Teacher",
      comment: "Over the classes someone teaches, when they also see their school's others.")

    return ForEach(list.groups(yours: yours)) { group in
      Section {
        ForEach(group.lines) { line in
          RowLink(
            value: AnySchoolPage(
              ClassPage(classID: line.classID, name: line.name, subjectID: line.subjectID))
          ) {
            row(line)
          }
        }
      } header: {
        if let name = group.name, !name.isEmpty { SectionTitle(Text(verbatim: name)) }
      }
    }
  }

  private func row(_ line: ClassLine) -> some View {
    ListRow(
      line.name,
      descriptionFacts: [
        line.subjectName, String(localized: "\(line.students) students", table: "Teacher"),
      ].compactMap(\.self), valuePart: .declared
    ) {
      if let key = line.subjectKey { SubjectGlyph(subject: SchoolSubject.color(of: key)) }
    } trailing: {
      if let progress = line.progress {
        Meter(value: progress)
          .frame(width: 72)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(
            Text(
              "\(progress.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))) taught",
              tableName: "Teacher",
              comment: "On a class: how much of the year's curriculum was taught, such as 40%."))
      }
    }
  }
}
