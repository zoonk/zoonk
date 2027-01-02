import SwiftUI
import ZoonkSchoolsAPI

/// A place, a class or a student of one school, by their name.
struct FindPage: SchoolPage {
  let schoolID: String

  static var title: Text { Text("Search", tableName: "Places") }
  static var prompt: Text { Text("A name or a class", tableName: "Places") }

  var failureScreen: FailureScreen { .people }
  var screen: some View { FindScreen(schoolID: schoolID) }
}

private struct FindScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(SchoolRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var typed = ""
  @State private var found: Resource<FoundPeople>?

  let schoolID: String

  private var words: String { typed.trimmingCharacters(in: .whitespaces) }

  var body: some View {
    let who = sessions.current?.who
    let school = who?.schools.first { $0.id == schoolID }
    let seesClasses = school?.areas["classes"] != nil
    let list = seesClasses ? dependencies.teacher.classes.lists[schoolID] : nil
    let places = (who.map { SchoolPlace.places(for: $0, at: school) } ?? []).filter {
      fits(String(localized: $0.title))
    }
    let classes = (list?.value?.classes ?? []).filter { fits($0.name) }
    let asks = seesClasses && StudentSearch.asks(words)
    let students = asks ? found?.value?.students ?? [] : []

    NavigationStack {
      ZoonkList {
        Section {
          SearchField(prompt: FindPage.prompt, typed: $typed, startsFocused: true)
        }

        Section {
          ForEach(places, id: \.self) { place in
            Button {
              router.open(place)
            } label: {
              ListRow(String(localized: place.title)) { RowSymbol(place.symbol) }
                .disclosureChevron()
            }
            .tint(.primary)
          }
          ForEach(classes, id: \.id) { one in
            Button {
              router.open(ClassPage(classID: one.id, name: one.name))
            } label: {
              ListRow(
                one.name,
                description: one.teachers.isEmpty ? nil : Text(verbatim: one.teachers.asList)
              ) {
                ClassCircle(name: one.name, isNamed: true, size: 44)
              }
              .disclosureChevron()
            }
            .tint(.primary)
          }
          ForEach(students, id: \.id) { student in
            FoundStudentRow(student: student, title: student.name) {
              router.open(StudentPage(personID: student.id, name: student.name))
            }
          }

          if asks, let found, found.lastReadFailed, found.value == nil {
            PartNotRead(read: found).listBlock()
          } else if asks, found?.value == nil {
            ProgressView().frame(maxWidth: .infinity, minHeight: 80).listBlock()
          } else if places.isEmpty, classes.isEmpty, students.isEmpty {
            Text("Nothing found. Try other words.", tableName: "Places")
              .typeStyle(.reading)
              .foregroundStyle(.mutedForeground)
              .listBlock()
          }
        }
      }
      .navigationTitle(FindPage.title)
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .looksForStudents(seesClasses ? words : "", at: schoolID, found: $found)
      .loads(list.map { [$0] } ?? [], refreshable: false)
    }
    .presentationDetents([.large])
  }

  private func fits(_ name: String) -> Bool {
    words.isEmpty || name.localizedStandardContains(words)
  }
}

/// The same search, where somebody looks for a person or a class.
struct FindField: View {
  @Environment(SchoolRouter.self) private var router

  let schoolID: String

  var body: some View {
    Button {
      router.show(sheet: FindPage(schoolID: schoolID))
    } label: {
      HStack(spacing: 10) {
        Image(systemName: "magnifyingglass").accessibilityHidden(true)
        FindPage.prompt
      }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .frame(maxWidth: .infinity, alignment: .leading)
      .fieldBorder()
      .contentShape(.rect)
    }
    .buttonStyle(.press)
  }
}
