import SwiftUI

/// Main's `ExamFacts`: when the exam is and who runs it, each only when the official notice says so.
struct ExamFacts: View {
  let exam: ExamPage

  var body: some View {
    if let date = exam.examDate {
      ExamFact(
        symbol: "calendar",
        label: Text(
          "Exam date", tableName: "Courses",
          comment: "Read aloud before an exam's date"),
        value: words(for: PlanDate.format(date, today: date, year: .always)))
    }

    if let board = exam.board {
      ExamFact(
        symbol: "building.columns",
        label: Text(
          "Run by", tableName: "Courses",
          comment: "Before the name of the organization that runs an exam."),
        value: board)
    }
  }

  private func words(for date: String) -> String {
    exam.examDateExpected
      ? String(
        localized: "Expected \(date)", table: "Courses",
        comment: "An exam's probable date, which its organizer can still move.")
      : date
  }
}

private struct ExamFact: View {
  let symbol: String
  let label: Text
  let value: String

  var body: some View {
    CourseHeroLine(symbol: symbol) {
      Text(value)
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityValue(Text(value))
  }
}

/// Main's `ExamSyllabus`: what's on the exam, as its official notice splits it.
struct ExamSyllabusSections: View {
  let exam: ExamPage
  let lead: String?
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    if !exam.parts.isEmpty {
      // A heading with nothing under it of its own heads the first part, as the course outline's.
      let headsParts = lead == nil

      Section {
        if let lead {
          Text(lead)
            .layoutSectionText()
        }
      } header: {
        SectionTitle(
          Text(
            "What’s on the exam", tableName: "Exam", comment: "The exam's subjects"),
          role: .section
        ) {
          if let notice = exam.noticeURL {
            OfficialGuideLink(url: notice)
          }
        }
        .padding(.top, headsParts ? listSectionGap : 0)
      }
      .sectionSpacing(headsParts ? 0 : listSectionGap)

      ForEach(exam.parts.indices, id: \.self) { index in
        ExamPartSection(part: exam.parts[index], key: "part:\(index)", disclosures: $disclosures)
      }
    }
  }
}

private struct OfficialGuideLink: View {
  let url: URL

  var body: some View {
    Link(destination: url) {
      Text(
        "Official guide", tableName: "Courses",
        comment:
          "Link to the official document that announces an exam and says what's on it (in Brazil, the “edital”). Use the word candidates use for it."
      )
      .softLink()
      .typeStyle(.note)
      .foregroundStyle(Color(.foreground))
      .contentShape(.rect.inset(by: -14))
    }
  }
}

private struct ExamPartSection: View {
  let part: ExamPage.Part
  let key: String
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    Section {
      ExamSubjectRows(subjects: part.subjects, key: key, disclosures: $disclosures)

      ForEach(part.choices.indices, id: \.self) { index in
        ExamChoicePanel(
          choice: part.choices[index], partQuestions: part.questions,
          key: "\(key):choice:\(index)", disclosures: $disclosures
        )
        .listRowSeparator(.hidden)
        .rowInsets(.top, index == 0 && part.subjects.isEmpty ? 4 : 12)
        .rowInsets(.bottom, 4)
      }
    } header: {
      if let name = part.name {
        SectionTitle(Text(name)) {
          if let questions = part.questions {
            questionCount(questions)
          }
        }
      } else if let questions = part.questions {
        questionCount(questions)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}

/// What candidates pick between: a panel of its own, so nobody reads every option as theirs.
private struct ExamChoicePanel: View {
  /// A choice longer than this shows its first options and folds the rest behind a button.
  private static let long = 8
  private static let first = 5

  let choice: ExamPage.Choice
  let partQuestions: Int?
  let key: String
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    let showsAll = $disclosures.isShowingAll(key, otherwise: choice.options.count <= Self.long)

    VStack(alignment: .leading, spacing: 0) {
      DividedRows {
        SectionTitle(Text(choice.name)) { count }

        ExamSubjectRows(
          subjects: showsAll.wrappedValue ? options : Array(options.prefix(Self.first)), key: key,
          disclosures: $disclosures)
      }

      if !showsAll.wrappedValue {
        Button {
          showsAll.wrappedValue = true
        } label: {
          Text(
            "Show \(options.count - Self.first) more", tableName: "Courses",
            comment: "Unfolds the rest of a long list of an exam's options")
        }
        .buttonStyle(.outline)
        .controlSize(.small)
        .padding(.top, 4)
        .padding(.bottom, 12)
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 4)
    .panel()
  }

  /// An option's count shows only where it isn't the whole part's, which the part already says.
  private var options: [ExamPage.Subject] {
    choice.options.map {
      $0.questions == partQuestions
        ? ExamPage.Subject(name: $0.name, onlyFor: $0.onlyFor, questions: nil, topics: $0.topics)
        : $0
    }
  }

  @ViewBuilder
  private var count: some View {
    if let take = choice.take {
      if choice.fewest < take {
        Text(
          "Pick up to \(take)", tableName: "Courses",
          comment: "Beside the name of a choice in an exam: the most options a candidate takes")
      } else {
        Text(
          "Pick \(take)", tableName: "Courses",
          comment: "Beside the name of a choice in an exam: how many options a candidate takes")
      }
    }
  }
}

/// The exam's subjects, each opening in place to what the notice says it covers.
private struct ExamSubjectRows: View {
  let subjects: [ExamPage.Subject]
  let key: String
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    ForEach(subjects.indices, id: \.self) { index in
      let subject = subjects[index]

      if subject.topics.isEmpty {
        row(subject)
      } else {
        let isOpen = $disclosures.isExpanded("\(key):\(index)", otherwise: false)

        SubjectFold(topics: subject.topics, isOpen: isOpen) {
          // An exam can name every job a subject is for: one line until the subject opens.
          row(subject, onlyForLines: isOpen.wrappedValue ? nil : 1)
        }
      }
    }
    .keepsChevronColumn(subjects.contains { !$0.topics.isEmpty })
  }

  private func row(_ subject: ExamPage.Subject, onlyForLines: Int? = nil) -> some View {
    ListRow(
      subject.name, description: onlyFor(subject), descriptionLineLimit: onlyForLines
    ) {
      EmptyView()
    } trailing: {
      if let questions = subject.questions {
        questionCount(questions)
      }
    }
    .accessibilityElement(children: .combine)
  }

  private func onlyFor(_ subject: ExamPage.Subject) -> Text? {
    guard !subject.onlyFor.isEmpty else {
      return nil
    }

    return Text(
      "Only for \(subject.onlyFor.joined(separator: ", "))", tableName: "Courses",
      comment:
        "Under an exam subject that only the candidates for some jobs or specialties sit. {options} lists them."
    )
  }
}

/// A subject and the topics it opens to, one row, so the hairlines stay between subjects. It pads
/// itself, so the subject's whole row takes a tap and its topics take none.
private struct SubjectFold<Label: View>: View {
  let topics: [String]
  @Binding var isOpen: Bool
  @ViewBuilder let label: Label

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      FoldRow(isUnfolded: $isOpen) {
        label
      }

      if isOpen {
        VStack(alignment: .leading, spacing: 8) {
          ForEach(topics.indices, id: \.self) { index in
            Text(topics[index])
          }
        }
        // Without its own height, a long list gives up a wrapped topic's last line to fit the row.
        .fixedSize(horizontal: false, vertical: true)
        .foregroundStyle(.mutedForeground)
        .padding(.trailing, MarkColumnMetrics.width + MarkColumnMetrics.gap)
        .padding(.bottom, rowPadding)
      }
    }
    .buttonStyle(.plain)
    .environment(\.dividedRowPadding, rowPadding)
    .padsItselfAsDividedRow()
    .rowInsets(.all, 0)
  }
}

private func questionCount(_ count: Int) -> Text {
  Text(
    "\(count) questions", tableName: "Exam",
    comment: "[assessment-count] The number of questions in an exam or a mock exam.")
}
