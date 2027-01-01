import SwiftUI
import ZoonkSchoolCore
import ZoonkSchoolsAPI

/// How long a class practices each week, as three numbers. On a cover pressing one is the answer, and in
/// a sheet `picked` is saved with the rest.
struct AmountTiles: View {
  static let usual = 20
  static let notSaved = LocalizedStringResource("That didn’t save. Try again.", table: "Today")
  static let amounts = [10, usual, 30]

  var picked: Int?
  /// The one on its way.
  var saving: Int?
  let pick: (Int) -> Void

  @Environment(\.isCoverCard) private var isOnCard

  var body: some View {
    HStack(spacing: 8) {
      ForEach(Self.amounts, id: \.self) { amount in
        let isOn = amount == picked

        Button {
          pick(amount)
        } label: {
          VStack(spacing: 2) {
            Text(amount, format: .number).typeStyle(.pageTitle)
            Text("minutes", tableName: "Teacher", comment: "Under a number of minutes, such as 20.")
              .typeStyle(.small)
              .lineLimit(1)
              .minimumScaleFactor(0.4)
          }
          .foregroundStyle(isOn ? Color(.background) : Color(.foreground))
          .coveredBySpinner(amount == saving)
          .padding(.vertical, 8)
          .frame(maxWidth: .infinity, minHeight: 80)
          .background(
            isOn ? Color(.foreground) : isOnCard ? Color(.background) : Color.muted,
            in: .rect(cornerRadius: Radius.xl, style: .continuous)
          )
          .contentShape(.rect(cornerRadius: Radius.xl, style: .continuous))
        }
        .buttonStyle(.press)
        .disabled(saving != nil)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isOn ? .isSelected : [])
      }
    }
    // On a card of its own, the cover's buttons stop at their words.
    .frame(minWidth: isOnCard ? 320 : nil, maxWidth: 384)
  }
}

/// Another amount, only some students, or no goal at all.
struct LanguageMinutesPage: SchoolPage {
  let subjectID: String
  let saved: (Int) -> Void

  static func == (one: Self, other: Self) -> Bool { one.subjectID == other.subjectID }
  func hash(into hasher: inout Hasher) { hasher.combine(subjectID) }

  var failureScreen: FailureScreen { .classes }
  var screen: some View { LanguageMinutesSheet(subjectID: subjectID, saved: saved) }
}

private struct LanguageMinutesSheet: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  /// Nil while one of the three is picked.
  @State private var typed: String?
  @State private var tile: Int?
  /// Nil until somebody is taken out or put back.
  @State private var picked: Set<String>?
  @State private var change = OneChange()

  let subjectID: String
  let saved: (Int) -> Void

  private var report: LanguageWeeks? { dependencies.teacher.languages.weeks[subjectID].value }
  private var students: [LanguageWeeks.WeeksPayloadPayload.StudentsPayloadPayload] {
    report?.weeks.first?.students ?? []
  }
  private var asked: Int { report?.rule?.minutes ?? 0 }
  private var start: Int { asked > 0 ? asked : AmountTiles.usual }
  private var text: String {
    typed ?? (tile != nil || AmountTiles.amounts.contains(start) ? "" : "\(start)")
  }
  private var amount: Int? {
    guard let typed else { return tile ?? start }
    return Int(typed).flatMap { (1...300).contains($0) ? $0 : nil }
  }

  /// Everybody until somebody is taken out.
  private var whom: Set<String> {
    let some = report?.rule?.enrollmentIds ?? []
    return picked ?? Set(some.isEmpty ? students.map(\.enrollmentId) : some)
  }

  var body: some View {
    DetailsSheet(
      title: Text("Minutes a week", tableName: "Teacher"),
      note: change.problem.map { _ in BarNote(AmountTiles.notSaved) }
    ) {
      Section {
        VStack(alignment: .leading, spacing: 20) {
          AmountTiles(picked: amount) {
            tile = $0
            typed = nil
          }
          LineField(
            text: Binding(get: { text }, set: { typed = $0 }),
            title: Text("Another amount", tableName: "Teacher"), limit: 6, keyboard: .numberPad)
          QuietDisclosure(label: whomLabel) { faces }
          ownAmounts
          if let report, let week = report.weeks.first, report.starts > week.from {
            LanguageStarts(report: report, week: week)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .listBlock()
      }
    } footer: {
      if asked > 0 {
        BusyButton(isBusy: change.running == "stop") {
          save(0, of: [], as: "stop")
        } label: {
          Text(
            "Stop", tableName: "Teacher",
            comment: "[button] A class stops having minutes to practice each week.")
        }
        .quietAction()
      }
      BusyButton(isBusy: change.running == "save") {
        // Nobody left out means the class, so whoever joins it later has it too.
        if let amount {
          save(amount, of: whom.count == students.count ? [] : whom.sorted(), as: "save")
        }
      } label: {
        Text("Save", tableName: "Teacher")
      }
      .buttonStyle(.mainAction)
      .disabled(amount == nil || whom.isEmpty)
    }
    .interactiveDismissDisabled(change.running != nil)
  }

  private var whomLabel: Text {
    whom.count == students.count
      ? Text("Everyone", tableName: "Teacher")
      : Text("\(whom.count) students", tableName: "Teacher")
  }

  /// Everybody or nobody with one press, and each by their face.
  private var faces: some View {
    let isAll = whom.count == students.count

    return VStack(alignment: .leading, spacing: 12) {
      ToggleChip(isOn: isAll) {
        picked = isAll ? [] : Set(students.map(\.enrollmentId))
      } label: {
        Text("Everyone", tableName: "Teacher")
      }
      FaceWall(
        people: students.map { student in
          FaceWall.Person(
            id: student.personId, name: ShownName(student.name),
            isPicked: whom.contains(student.enrollmentId), keepsGround: true
          ) { picked = whom.symmetricDifference([student.enrollmentId]) }
        })
    }
  }

  /// Who has another amount, since one for everyone would take it from them.
  @ViewBuilder private var ownAmounts: some View {
    if let report, report.rule?.enrollmentIds.isEmpty == true {
      let own = report.own.compactMap { one -> (names: String, minutes: Int)? in
        let names = students.filter { one.enrollmentIds.contains($0.enrollmentId) }
          .map(\.name.short)
        return names.isEmpty ? nil : (names: names.asList, minutes: one.minutes)
      }

      if !own.isEmpty {
        VStack(alignment: .leading, spacing: 4) {
          ForEach(own, id: \.names) { one in
            Text(
              "\(one.names): \(one.minutes) minutes a week", tableName: "Teacher",
              comment:
                "In a sheet that sets how many minutes a class practices each week: the students who have another amount, such as “Ana and Ben: 10 minutes a week”."
            )
          }
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func save(_ amount: Int, of students: [String], as name: String) {
    let store = dependencies.teacher.languages
    change.run(name, [AnyHashable(amount), students]) { key in
      await store.ask(amount, of: students, in: subjectID, key: key)
    } then: { _ in
      saved(amount)
      dismiss()
    }
  }
}

/// A change given late in a week starts with the next one, and the page says so.
struct LanguageStarts: View {
  let report: LanguageWeeks
  let week: LanguageWeeks.WeeksPayloadPayload

  static func words(_ report: LanguageWeeks, _ week: LanguageWeeks.WeeksPayloadPayload) -> String {
    String(
      localized: "Starts \(PlanDate.text(report.starts, today: week.from))", table: "Teacher",
      comment: "The day a new number of minutes a week starts.")
  }

  var body: some View {
    Text(verbatim: Self.words(report, week)).typeStyle(.body).foregroundStyle(.mutedForeground)
  }
}
