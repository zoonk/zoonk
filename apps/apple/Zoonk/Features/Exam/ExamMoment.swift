import SwiftUI

struct ExamMoment: Hashable, OmittableAPIContent, Sendable {
  enum Stage: String, Decodable, Sendable {
    case dayBefore
    case examDay
    case afterExam
  }

  var checklist: [ExamView.ChecklistItem]
  var day: ExamView.Day?
  var resultReported: Bool
  var examName: String
  var stage: Stage
  var tools: [String]
}

/// Main's `ExamChecklist` on the Exam screen: what to bring, then the tools the exam allows.
struct ExamChecklistSection: View {
  let items: [ExamView.ChecklistItem]
  let tools: [String]
  /// Main's checklist saves nothing: a calm reminder, kept above the panes while the learner stays.
  @Binding var checked: Set<ExamView.ChecklistItem>

  var body: some View {
    if !items.isEmpty {
      Section {
        ExamChecklistRows(items: items, checked: $checked)
      } footer: {
        SectionFooter {
          ExamToolsLine(tools: tools)
        }
      }
    }
  }
}

/// Under the checklist, the tools the exam allows.
struct ExamToolsLine: View {
  let tools: [String]

  var body: some View {
    if !tools.isEmpty {
      Text(
        "What you may use: \(tools.formatted(.list(type: .and)))", tableName: "Exam",
        comment: "The tools the exam allows")
    }
  }
}

/// The exam day's checklist, its tally then one row an item, ticked in place.
struct ExamChecklistRows: View {
  let items: [ExamView.ChecklistItem]
  @Binding var checked: Set<ExamView.ChecklistItem>

  var body: some View {
    if !items.isEmpty {
      LabeledContent {
        Text(tally)
          .monospacedDigit()
      } label: {
        Text("For exam day", tableName: "Exam", comment: "Title of the exam day's checklist")
      }
      .typeStyle(.body)
      .announcesStatus(tally)
    }

    ForEach(items, id: \.self) { item in
      let isDone = checked.contains(item)

      Button {
        if isDone {
          checked.remove(item)
        } else {
          checked.insert(item)
        }
      } label: {
        Label {
          Text(item.label)
        } icon: {
          Image(systemName: isDone ? "checkmark.circle.fill" : "circle")
            .foregroundStyle(isDone ? AnyShapeStyle(.success) : AnyShapeStyle(.mutedForeground))
        }
      }
      .tint(.primary)
      .accessibilityAddTraits(isDone ? .isSelected : [])
    }
  }

  private var tally: String {
    String(
      localized: "\(checked.intersection(items).count) of \(items.count)",
      table: "Exam", locale: .appLanguage, comment: "Checklist items ticked off of all of them")
  }
}

extension ExamMoment {
  var dayLine: String {
    guard let day, studyDate(day.date) != nil else { return "" }
    let date = PlanDate.format(day.date, .sentence, today: PlanDate.today(), weekday: true)
    return [date, day.startTime.flatMap(examTimeOfDay)].compactMap { $0 }.joinedFacts()
  }

  var title: String {
    switch stage {
    case .dayBefore:
      String(localized: "\(examName) is tomorrow", table: "Exam", comment: "The day before")
    case .examDay:
      String(localized: "\(examName) is today", table: "Exam", comment: "Exam day")
    case .afterExam:
      String(localized: "Your exam is over", table: "Home", comment: "After exam day")
    }
  }

  var openLabel: Text { Text("See your exam", tableName: "Home", comment: "Opens the exam") }
}

extension ExamView.ChecklistItem {
  fileprivate var label: String {
    switch self {
    case .documents:
      String(
        localized: "Photo ID and your registration card", table: "Exam", comment: "Checklist")
    case .blackPen:
      String(localized: "A black pen with a clear barrel", table: "Exam", comment: "Checklist")
    case .route:
      String(localized: "Your route there, with time to spare", table: "Exam", comment: "Checklist")
    case .examTime:
      String(
        localized: "When the gates close and the exam starts", table: "Exam", comment: "Checklist")
    case .sleep:
      String(localized: "A good night’s sleep", table: "Exam", comment: "Checklist")
    case .materials:
      String(
        localized: "What your teacher lets you bring, like a pen or a calculator", table: "Exam",
        comment: "Checklist")
    }
  }
}

/// An exam's start time, as its notice gives it ("13:30"), in the device's clock.
func examTimeOfDay(_ text: String) -> String? {
  let parts = text.split(separator: ":").compactMap { Int($0) }

  guard parts.count >= 2, (0..<24).contains(parts[0]), (0..<60).contains(parts[1]) else {
    return nil
  }

  return PlanDate.timeOfDay(minutes: parts[0] * 60 + parts[1])
}
