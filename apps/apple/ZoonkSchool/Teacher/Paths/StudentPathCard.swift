import SwiftUI
import ZoonkSchoolsAPI

/// The path a student is on, with what it came from, and the one button that changes it.
struct StudentPathCard: View {
  @Environment(SchoolRouter.self) private var router
  @Environment(\.openURL) private var openURL

  let path: StudentWork.Path
  let personID: String
  /// At the school.
  let today: String
  let change: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      AccessibilityStack(alignment: .top, spacing: 12) {
        Text(withSigns: path.goal.name)
          .typeStyle(.stepHeading)
          .wholeWords(path.goal.name, in: .stepHeading)
          .accessibilityAddTraits(.isHeader)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.top, 4)
        if path.mayChange {
          Button(action: change) {
            Text(
              "Change", tableName: "Paths",
              comment: "Opens a student's learning path to take something out or add to it.")
          }
          .buttonStyle(.outline)
          .onCover()
        }
      }

      StopChain(stops: path.stops.map(ShownStop.init)) {
        openURL(WebAddress.school("given/\($0.id)"))
      }

      if let why {
        Button {
          router.open(
            StudentSkillPage(personID: personID, skillID: path.goal.id, name: path.goal.name))
        } label: {
          HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(verbatim: why).multilineTextAlignment(.leading)
            Image(systemName: "chevron.forward").imageScale(.small).accessibilityHidden(true)
          }
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .frame(minHeight: 32)
          .contentShape(.rect)
        }
        .buttonStyle(.press)
      }
    }
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Color.success.opacity(0.15), in: .rect(cornerRadius: Radius.xl, style: .continuous))
  }

  /// What it was made from: the work where they missed the most of it, with its questions when they have
  /// numbers.
  private var why: String? {
    let most = mostMissed(path.why, in: \.assignmentId)
    guard let first = most.first else { return nil }
    let day = SchoolDay.past(first.answeredOn, today: today)
    let numbers = most.compactMap(\.number).sorted()

    switch first.kind {
    // A practice goes by the skill's own name, which the card already has.
    case .lesson: return "\(StopKind.lesson.words), \(day)"
    case .practice: return "\(StopKind.practice.words), \(day)"
    case .test where !numbers.isEmpty:
      let list = numbers.map(String.init).formatted(.list(type: .and).locale(.appLanguage))
      return numbers.count == 1
        ? String(
          localized: "\(first.title), question \(list)", table: "Paths",
          comment:
            "What a student's learning path was made from: a test and the question they missed.")
        : String(
          localized: "\(first.title), questions \(list)", table: "Paths",
          comment:
            "What a student's learning path was made from: a test and the questions they missed. The second variable is a list such as 2 and 5."
        )
    default: return "\(first.title), \(day)"
    }
  }
}
