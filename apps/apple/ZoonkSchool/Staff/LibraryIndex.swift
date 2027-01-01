import SwiftUI
import ZoonkSchoolsAPI

/// Where a teacher finds something to teach: by what it's about, by subject, and what they made. Each
/// page of it is the web's.
struct LibraryIndex: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions

  var body: some View {
    if let school = sessions.here.school {
      LibraryDoors(
        list: school.areas["classes"] == nil
          ? nil : dependencies.teacher.classes.lists[school.id]
      )
      .id(school.id)
    }
  }
}

private struct LibraryDoors: View {
  @Environment(\.openURL) private var openURL
  @State private var typed = ""

  let list: Resource<SchoolClasses>?

  private var words: String { typed.trimmingCharacters(in: .whitespacesAndNewlines) }
  private var search: URL { WebAddress.school("library", query: ["find": words]) }

  var body: some View {
    PlacePage(.library) {
      Section {
        SearchField(
          prompt: Text("What are you teaching?", tableName: "Places"), typed: $typed
        )
        .onSubmit { if !words.isEmpty { openURL(search) } }
        if !words.isEmpty {
          WebPageButton(words: FindPage.title, page: search)
            .buttonStyle(.mainAction)
            .listBlock()
        }
      }

      Section {
        if let list, list.value == nil, !list.lastReadFailed {
          ProgressView().frame(maxWidth: .infinity, minHeight: 120).listBlock()
        } else {
          doors.listBlock()
        }
      }
    }
    .loads(list.map { [$0] } ?? [])
  }

  private var doors: some View {
    let all = list?.value
    let own = Set((all?.classes ?? []).flatMap(\.subjects).filter(\.isMine).map(\.key))
    let subjects = (all?.subjects ?? []).filter { own.contains($0.key) }
    let languages = all?.languages ?? []

    return Doors {
      ForEach(subjects, id: \.key) { one in
        Door(
          SchoolSubject.name(one.name.additionalProperties, in: languages),
          art: .subject(one.key, languages: languages), isOnWeb: true
        ) { openURL(WebAddress.school("library/subjects/\(one.key)")) }
      }
      if subjects.isEmpty {
        door(String(localized: SchoolPlace.subjects.title), .library, page: "library")
      }
      door(
        String(
          localized: "Yours", table: "Places",
          comment: "[teacher-made] What a teacher planned or made."), .theirWork,
        page: "library/yours")
      door(
        String(
          localized: "Questions", table: "Places",
          comment: "[question-label] Opens the questions there are for a test."), .test,
        page: "library/questions")
      door(String(localized: "Training", table: "Places"), .training, page: "library/training")
    }
  }

  private func door(_ title: String, _ kind: PictureKind, page: String) -> some View {
    Door(title, kind: kind, isOnWeb: true) { openURL(WebAddress.school(page)) }
  }
}
