import SwiftUI
import ZoonkSchoolsAPI

/// Their subjects, for a child who doesn't read yet and so has no places in a bar.
struct SubjectsPage: SchoolPage {
  var failureScreen: FailureScreen { .subjects }
  var screen: some View { SubjectsScreen() }
}

/// A card for each of a student's subjects, then their grades once a teacher shared some, and every
/// course they finished here, whatever year it was.
struct SubjectsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  private var student: StudentStore { dependencies.student }

  var body: some View {
    Group {
      switch student.subjects.state {
      case .loaded(let mine):
        PlacePage(.subjects) {
          Section { content(mine).listBlock() }
        }
      case .failed(let error):
        PageNotRead(error: error) { await student.subjects.refresh() }
          .barTitleAfterHero(String(localized: SchoolPlace.subjects.title))
      case .idle, .loading, .empty:
        PageLoading()
          .barTitleAfterHero(String(localized: SchoolPlace.subjects.title))
      }
    }
    .loads(student.subjects, student.certificates, student.marks)
  }

  @ViewBuilder private func content(_ mine: OwnSubjects) -> some View {
    let marks = student.marks.value?.shared?.paper.words.myMarks
    let certificates = student.certificates.value?.certificates ?? []

    if mine.subjects.isEmpty, marks == nil, certificates.isEmpty {
      CoverShelf {
        SchoolCover(
          .kind(.nothing), title: String(localized: "Nothing here yet", table: "Study"),
          ground: .calm)
      }
    } else {
      Doors {
        ForEach(mine.subjects, id: \.id) { subject in
          let name = SchoolSubject.name(subject.name.additionalProperties, in: mine.languages)
          Door(
            name,
            art: subject.language == nil
              ? .subject(subject.key, languages: mine.languages) : .kind(.talk)
          ) {
            router.open(SubjectPage(classSubjectID: subject.id, name: name))
          }
        }
        if let marks {
          Door(marks, kind: .grades) { router.open(MyMarksPage(name: marks)) }
        }
        ForEach(certificates, id: \.code) { one in
          Door(
            one.title, kind: .reportCard,
            line: String(
              localized: "Certificate", table: "Study",
              comment: "Under a course a student finished.")
          ) {
            router.open(CertificatePage(code: one.code))
          }
        }
      }
    }
  }
}
