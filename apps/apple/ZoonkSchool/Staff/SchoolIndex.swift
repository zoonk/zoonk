import SwiftUI
import ZoonkSchoolsAPI

/// Everybody at a school and its classes, for whoever runs it.
struct SchoolIndex: View {
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    if let school = sessions.here.school { SchoolDoors(school: school).id(school.id) }
  }
}

private struct SchoolDoors: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  let school: SchoolHere

  private func everyone(_ kind: PeopleKey.Kind) -> Resource<SchoolPeople> {
    dependencies.teacher.classes.everyone[.init(schoolID: school.id, kind: kind)]
  }

  var body: some View {
    let list =
      school.areas["classes"] == nil ? nil : dependencies.teacher.classes.lists[school.id]
    let (students, staff) = (everyone(.students), everyone(.staff))
    let families = school.keepsRecords ? everyone(.families) : nil
    let canAdd = ["people", "contacts", "roles"].contains { school.areas[$0] == .change }
    let reads: [(any CachedResource)?] = [list, students, families, staff]
    // Each answer counts all three.
    let counts = students.value?.counts ?? staff.value?.counts ?? families?.value?.counts

    PlacePage(
      .school,
      action: {
        if canAdd {
          WebPageButton(
            words: Text("Add", tableName: "Places"), page: WebAddress.school("people/add")
          )
          .buttonStyle(.outline)
        }
      },
      content: {
        Section { FindField(schoolID: school.id).listBlock() }
        Section {
          Doors {
            if let list { classes(list) }
            door(
              String(localized: "Students", table: "Places"), .loginCard, students,
              counts.map { Int($0.students) }, page: "people/students")
            if let families {
              door(
                String(localized: "Families", table: "Places"), .home, families,
                counts.map { Int($0.families) },
                page: "people/families")
            }
            door(
              String(localized: "Staff", table: "Places"), .helpers, staff,
              counts.map { Int($0.staff) },
              page: "people/staff")
          }
          .listBlock()
        }
      }
    )
    .loads(reads.compactMap(\.self))
  }

  private func classes(_ list: Resource<SchoolClasses>) -> some View {
    let names = list.value?.classes.map(\.name) ?? []

    return Door(
      String(localized: SchoolPlace.classes.title),
      art: names.isEmpty && !list.isOnItsWay
        ? .kind(.school)
        : .drawing { side in
          AnyView(
            HStack(spacing: side * 0.06) {
              ForEach(names.prefix(2), id: \.self) {
                ClassCircle(name: $0, isOnCard: true, size: side * 0.72)
              }
            }
            .fixedSize())
        },
      line: line(list.value.map { _ in names.count }, list)
    ) { router.open(AllClassesPage()) }
  }

  private func door(
    _ title: String, _ kind: PictureKind, _ read: Resource<SchoolPeople>, _ count: Int?,
    page: String
  ) -> some View {
    let people = read.value?.people.prefix(3).map { FacePerson(id: $0.id, name: $0.name) } ?? []

    return Door(
      title, art: people.isEmpty && !read.isOnItsWay ? .kind(kind) : .faces(people),
      line: line(count, read), isOnWeb: true
    ) { openURL(WebAddress.school(page)) }
  }

  /// Its place is kept while it's on its way, so nothing moves as it comes.
  private func line(_ count: Int?, _ read: Resource<some Equatable & Sendable>) -> String? {
    count.map { $0 > 0 ? $0.formatted() : " " } ?? (read.isOnItsWay ? " " : nil)
  }
}

extension Resource {
  /// Nothing came yet, and it didn't fail either.
  fileprivate var isOnItsWay: Bool {
    switch state {
    case .idle, .loading: true
    case .empty, .failed, .loaded: false
    }
  }
}
