import SwiftUI

/// An exam's next day in words, as its notice says it; nil when no document names one.
func examDayWords(_ date: String?, expected: Bool) -> String? {
  guard let date else { return nil }
  let day = PlanDate.format(date, today: date, year: .always)

  return expected
    ? String(
      localized: "Expected \(day)", table: "Courses",
      comment: "An exam's probable date, which its organizer can still move.")
    : day
}

/// Main's `readLastExam`: when it was last held, in words, for an exam with no day ahead.
func lastExamWords(_ year: Int?) -> String? {
  year.map {
    String(
      localized: "Last exam: \(String($0))", table: "Courses",
      comment:
        "Under an exam's name, when no date of its next one is known: the year it was last held. In Portuguese such an exam can also be a “concurso”."
    )
  }
}

/// Main's `readExamPay`: what an exam's job pays, in words, as its notice says it.
func examPayWords(_ pay: ExamPage.Pay?) -> String? {
  guard let pay else { return nil }
  let digits = pay.amount.rounded() == pay.amount ? 0 : 2
  let amount = pay.amount.formatted(
    .currency(code: pay.currency).precision(.fractionLength(digits)).locale(.appLanguage))

  return switch pay.per {
  case .hour:
    String(
      localized: "Starting pay: \(amount) an hour", table: "Courses",
      comment:
        "Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price."
    )
  case .month:
    String(
      localized: "Starting pay: \(amount) a month", table: "Courses",
      comment:
        "Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price."
    )
  case .week:
    String(
      localized: "Starting pay: \(amount) a week", table: "Courses",
      comment:
        "Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price."
    )
  case .year:
    String(
      localized: "Starting pay: \(amount) a year", table: "Courses",
      comment:
        "Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price."
    )
  }
}

/// Main's `ExamFacts`: what it's for, what that pays, when the exam is, or was last, and who runs
/// it, each only when the official notice says so.
struct ExamFacts: View {
  let board: String?
  let day: String?
  let job: String?
  let lastExam: String?
  let pay: String?

  init(exam: ExamPage) {
    board = exam.board
    day = examDayWords(exam.examDate, expected: exam.examDateExpected)
    job = exam.onlyJob?.name
    lastExam = lastExamWords(exam.lastYear)
    pay = examPayWords(exam.pay)
  }

  /// What only this job's notice says: the page already says what every job shares.
  init(job: ExamPage.Job, of exam: ExamPage) {
    board = exam.board == nil ? job.board : nil
    day = exam.examDate == nil ? examDayWords(job.examDate, expected: job.examDateExpected) : nil
    self.job = nil
    lastExam = exam.lastYear == nil ? lastExamWords(job.lastYear) : nil
    pay = exam.pay == nil ? examPayWords(job.pay) : nil
  }

  var body: some View {
    if let job {
      ExamFact(symbol: "briefcase", value: job)
    }

    if let pay {
      ExamFact(symbol: "banknote", value: pay)
    }

    if let day {
      ExamFact(
        symbol: "calendar",
        label: Text(
          "Exam date", tableName: "Courses",
          comment: "Read aloud before an exam's date"),
        value: day)
    } else if let lastExam {
      ExamFact(symbol: "calendar", value: lastExam)
    }

    if let board {
      ExamFact(
        symbol: "building.columns",
        label: Text(
          "Run by", tableName: "Courses",
          comment: "Before the name of the organization that runs an exam."),
        value: board)
    }
  }
}

private struct ExamFact: View {
  let symbol: String
  /// Read aloud before a value that doesn't say what it is.
  var label: Text?
  let value: String

  var body: some View {
    CourseHeroLine(symbol: symbol) {
      Text(value)
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label ?? Text(value))
    .accessibilityValue(Text(label == nil ? "" : value))
  }
}

/// Main's `ExamOrder`: where a plan for this exam starts, by what its own notice says each subject
/// counts.
struct ExamOrderSection: View {
  let exam: ExamPage

  @ScaledMetric(relativeTo: .subheadline) private var em = 14.0

  var body: some View {
    let order = exam.shownOrder

    if !order.worth.isEmpty {
      Section {
        VStack(alignment: .leading, spacing: 0) {
          if let job = order.job {
            Text(verbatim: job)
              .typeStyle(.rowTitle)
              .foregroundStyle(.mutedForeground)
              .padding([.horizontal, .top], 1.3 * min(em, 20))
          }

          WorthList(worth: order.worth)
            .environment(\.drawingEm, em)
            .environment(\.celebrates, false)
        }
        .panel()
        .rowInsets(.top, 4)
      } header: {
        SectionTitle(title, role: .section)
      }
    }
  }

  private var title: Text {
    let usual = Text(
      "There’s too much to study.", tableName: "Courses",
      comment:
        "What a candidate feels looking at everything their exam covers. “Start with what counts most.” answers it."
    ).foregroundStyle(.mutedForeground)
    let here = Text(
      "Start with what counts most.", tableName: "Courses",
      comment:
        "Follows “There’s too much to study.” and answers it: a plan starts with what gives the most points on the exam."
    )
    return Text("\(usual)\n\(here)")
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

      if exam.jobs.isEmpty {
        ExamPartSections(parts: exam.parts, key: "part", disclosures: $disclosures)
      } else {
        ForEach(exam.jobs) { job in
          ExamJobSections(exam: exam, job: job, disclosures: $disclosures)
        }
      }
    }
  }
}

private struct ExamPartSections: View {
  let parts: [ExamPage.Part]
  let key: String
  @Binding var disclosures: CourseOutlineDisclosures

  var body: some View {
    ForEach(parts.indices, id: \.self) { index in
      ExamPartSection(part: parts[index], key: "\(key):\(index)", disclosures: $disclosures)
    }
  }
}

/// Main's `SyllabusJob`: one of the exam's jobs, phases or papers, which opens to what it asks and
/// what only its notice says.
private struct ExamJobSections: View {
  let exam: ExamPage
  let job: ExamPage.Job
  @Binding var disclosures: CourseOutlineDisclosures

  private var noticeURL: URL? {
    exam.noticeURL == nil ? job.noticeURL : nil
  }

  var body: some View {
    let key = "job:\(job.name)"
    let isOpen = $disclosures.isExpanded(key, otherwise: exam.jobs.count == 1)

    Section {
      OutlineDisclosure(isExpanded: isOpen) {
        ExamFacts(job: job, of: exam)

        if let noticeURL {
          OfficialGuideLink(url: noticeURL)
        }
      } label: {
        SectionTitle(Text(verbatim: job.name), role: .section) {
          if let questions = job.questions {
            questionCount(questions)
          }
        }
      }
    }

    if isOpen.wrappedValue {
      ExamPartSections(parts: job.parts, key: key, disclosures: $disclosures)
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

func questionCount(_ count: Int) -> Text {
  Text(
    "\(count) questions", tableName: "Exam",
    comment: "[assessment-count] The number of questions in an exam or a mock exam.")
}
