import SwiftUI
import ZoonkSchoolsAPI

/// A student's subjects, the certificates they've earned and, once a teacher shared some, their
/// marks.
struct SubjectsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  private var student: StudentStore { dependencies.student }

  var body: some View {
    Group {
      switch student.subjects.state {
      case .loaded(let mine):
        PlacePage(.subjects) {
          subjects(mine)
          certificates
          marks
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

  @ViewBuilder
  private func subjects(_ mine: OwnSubjects) -> some View {
    Section {
      if mine.subjects.isEmpty {
        Text("Nothing here yet", tableName: "Study")
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()
      }

      ForEach(mine.subjects, id: \.id) { subject in
        let name = SchoolSubject.name(subject.name.additionalProperties, in: mine.languages)

        OpenRow {
          router.open(SubjectPage(classSubjectID: subject.id, name: name))
        } label: {
          ListRow(name, stacksValue: false, valuePart: .glyphs) {
            SubjectGlyph(subject: SchoolSubject.color(of: subject.key))
          } trailing: {
            if let share = subject.share {
              Meter(value: share)
                .frame(width: 96)
                .accessibilityLabel(
                  Text(
                    "\(share, format: .percent.precision(.fractionLength(0))) done",
                    tableName: "Study",
                    comment: "How much of a subject or a class's goal is done, such as “45% done”.")
                )
            }
          }
        }
      }
    }
  }

  @ViewBuilder private var certificates: some View {
    if let earned = student.certificates.value?.certificates, !earned.isEmpty {
      Section {
        ForEach(earned, id: \.code) { one in
          OpenRow {
            router.open(CertificatePage(code: one.code))
          } label: {
            ListRow(one.title) { RowSymbol("rosette") }
          }
        }
      } header: {
        SectionTitle(Text("Certificates", tableName: "Study"))
      }
    }
  }

  @ViewBuilder private var marks: some View {
    if let name = student.marks.value?.shared?.paper.words.myMarks {
      Section {
        Button {
          router.open(MyMarksPage(name: name))
        } label: {
          Text(verbatim: name)
        }
        .buttonStyle(.outline)
        .controlSize(.large)
        .listBlock()
      }
    }
  }
}

/// A row that opens a page, ending in the app's one chevron.
struct OpenRow<Label: View>: View {
  let open: () -> Void
  @ViewBuilder let label: Label

  var body: some View {
    Button(action: open) {
      label
        .disclosureChevron()
        .paddedAsDividedRow()
    }
    .tint(.primary)
    .padsItselfAsDividedRow()
  }
}
