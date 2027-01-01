import SwiftUI

/// Everyone starts here, and a tap says who isn't. Nothing counts until "Done", which this device
/// keeps first and then sends, so it takes three taps with a signal or without one.
struct AttendancePage: SchoolPage {
  let place: RollPlace

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .attendance }
  var screen: some View { AttendanceScreen(place: place) }
}

private struct AttendanceScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var model: AttendanceModel

  private let title = LocalizedStringResource("Who’s missing?", table: "Teacher")

  init(place: RollPlace) {
    _model = State(initialValue: AttendanceModel(place: place))
  }

  var body: some View {
    let store = dependencies.teacher.attendance
    let roll = store.roll(model.place)

    NavigationStack {
      Group {
        switch roll.state {
        case .loaded(let value):
          RollView(
            base: RollBase(value, waiting: store.onDevice.first { $0.content.isOf(value) }),
            // With no signal only today is on the device.
            isOffline: roll.lastReadFailed, model: model)
        case .failed, .empty:
          PageNotRead(roll)
        case .idle, .loading: PageLoading()
        }
      }
      .barTitleAfterHero(String(localized: title))
      .taskClose { CloseButton { dismiss() } }
    }
    .loads(roll)
  }
}

private struct RollView: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @Environment(\.stacksContent) private var isStacked
  @State private var isPickingDay = false
  @State private var isSayingWhy = false
  @State private var isReadingCards = false
  @State private var isReadingAlerts = false
  private let faceWidth = FaceWidth()

  let base: RollBase
  let isOffline: Bool
  let model: AttendanceModel

  private var roll: Roll { base.roll }
  private var marks: RollMarks { model.marks(over: base) }
  private var mayTake: Bool { roll.isOpen && roll.canChange }
  private var picked: Roll.Student? { roll.students.first { $0.id == model.pickedID } }

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          LocalizedStringResource("Who’s missing?", table: "Teacher"),
          supporting: Text(verbatim: facts)
        ) {
          if roll.isOpen { missing }
        }
        .listBlock()
      }

      Section {
        if roll.slots.count > 1 {
          // Which lesson, or which part of the day.
          PickChips(
            roll.slots.map { .init(id: $0.slot, name: roll.name(of: $0), isDone: $0.isTaken) },
            picked: roll.slot?.slot, name: Text(verbatim: roll.className)
          ) { model.open(day: roll.day, slot: $0) }
          .listBlock()
        }
      }

      Section {
        if base.waiting?.wasTried == true { SavedOnDevice().listBlock() }
      }

      let found = roll.students.filter {
        $0.foundWords != nil && !roll.codes.of(marks[$0.id]).isHere
      }

      if !found.isEmpty {
        Section {
          ForEach(found) { student in
            ListRow(student.name.full, description: student.foundWords.map { Text(verbatim: $0) }) {
              DoneMark()
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(StudentFace.found))
      }

      // Over the faces, so somebody new to the class meets it first. Whose it is opens in a sheet, since
      // the class may be looking at the same screen.
      if roll.isOpen, !alerted.isEmpty {
        Section {
          SheetRow(title: Text(Self.alertsTitle), valuePart: .declared) {
            isReadingAlerts = true
          } leading: {
            RowSymbol("exclamationmark.circle").foregroundStyle(.warning)
          } trailing: {
            Text(alerted.count, format: .number)
          }
        }
      }

      Section {
        if roll.isOpen {
          FaceGrid(faceWidth: faceWidth.value) {
            ForEach(roll.students) { student in
              StudentFace(
                student: student, code: roll.codes.of(marks[student.id]), languages: roll.languages
              ) {
                model.mark(
                  student.id, as: marks[student.id] == nil ? roll.codes.away : nil, over: base)
              }
              .disabled(!roll.canChange)
            }
          }
          .listBlock()
        } else {
          Text("No class this day", tableName: "Teacher")
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listBlock()
        }
      }
    }
    .modifier(TakingBar(isShown: mayTake, note: BarNote { said }) { finish() })
    .toolbar {
      if mayTake, roll.hasCards {
        ToolbarItem(placement: .topBarTrailing) {
          Button {
            isReadingCards = true
          } label: {
            Label {
              Text(
                "Use their cards", tableName: "Teacher",
                comment: "[button] Takes attendance from the paper cards a class holds up.")
            } icon: {
              Image(systemName: "qrcode.viewfinder")
            }
          }
        }
      }

      if !isOffline {
        ToolbarItem(placement: .topBarTrailing) { dayButton }
      }
    }
    // The page was left open past midnight, or the school picked another lesson than this device did:
    // these were said of the one before.
    .onChange(of: RollPlace(classID: roll.classID, day: roll.day, slot: roll.slot?.slot)) {
      model.forgetTaps()
    }
    .presentsSheet(isPresented: $isPickingDay) {
      PickDaySheet(
        title: Text("Another day", tableName: "Teacher"), day: roll.day,
        days: roll.daysSoFar
      ) { day in
        if day != roll.day { model.open(day: day) }
      }
    }
    .presentsSheet(isPresented: $isReadingAlerts) { AlertsSheet(students: alerted) }
    .presentsCover(isPresented: $isReadingCards) {
      RollCards(roll: roll) { model.keepCards($0, over: base) }
        .zoonkStyles()
        .presentationBackground(Color(.background))
    }
    .presentsSheet(isPresented: $isSayingWhy) {
      if let picked {
        WhySheet(roll: roll, student: picked, code: roll.codes.of(marks[picked.id])) {
          model.mark(picked.id, as: $0, over: base)
        }
      }
    }
  }

  fileprivate static let alertsTitle = LocalizedStringResource(
    "Health alerts", table: "Teacher",
    comment: "Opens what everyone with these students must know, such as an allergy.")

  private var alerted: [Roll.Student] { roll.students.filter { !$0.alerts.isEmpty } }

  /// Which class it is, on what day and, where it has one, at what time.
  private var facts: String {
    let slot = roll.every == .lesson && roll.slots.count == 1 ? roll.slots.first : nil
    return [
      roll.className, PlanDate.text(roll.day, today: roll.today, weekday: true),
      slot.map(roll.name),
    ].compactMap(\.self).filter { !$0.isEmpty }.joinedFacts()
  }

  /// The answer to "Who's missing?" in numbers.
  private var missing: some View {
    let of = roll.students.count
    let words = String(
      localized: "\(of - roll.countHere(marks)) of \(of)", table: "Teacher",
      comment: "How many students are missing, of how many in the class.")

    return BigQuantity(words, style: .heroTitle)
      .announcesStatus(words)
  }

  private var dayButton: some View {
    Button {
      isPickingDay = true
    } label: {
      Label {
        Text("Another day", tableName: "Teacher")
      } icon: {
        Image(systemName: "calendar")
      }
      .labelStyle(.iconOnly)
    }
  }

  /// Late, or a reason, for whoever was tapped last. Its room is always there, so the button under it
  /// never moves, but for the largest words, which would leave the students none.
  private var said: some View {
    ZStack(alignment: .leading) {
      if !isStacked {
        SaidRow(
          name: roll.students.first?.name.short ?? "", quick: roll.quickCodes, reason: nil,
          code: nil, languages: roll.languages, hasReasons: true, pick: { _ in }, why: {}
        )
        .hidden()
      }

      if let picked {
        SaidRow(
          name: picked.name.short, quick: roll.quickCodes,
          reason: roll.reasons.first { $0.key == marks[picked.id] },
          code: marks[picked.id], languages: roll.languages, hasReasons: !roll.reasons.isEmpty,
          pick: { model.mark(picked.id, as: $0, over: base) }, why: { isSayingWhy = true })
      } else if !base.isTaken {
        Text("Not taken yet", tableName: "Teacher")
          .foregroundStyle(.mutedForeground)
      } else if marks.isEmpty {
        Text("Everyone’s here", tableName: "Teacher")
          .foregroundStyle(.mutedForeground)
      }
    }
    .typeStyle(.body)
  }

  private func finish() {
    if let taken = model.taking(base) {
      dependencies.teacher.attendance.take(taken, of: roll.className)
    }
    dismiss()
  }
}

private struct AlertsSheet: View {
  let students: [Roll.Student]

  var body: some View {
    DetailsSheet(title: Text(RollView.alertsTitle)) {
      Section {
        ForEach(students) { student in
          VStack(alignment: .leading, spacing: 4) {
            Text(verbatim: student.name.full).typeStyle(.rowTitle)
            ForEach(student.alerts, id: \.self) { Text(verbatim: $0).typeStyle(.body) }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .accessibilityElement(children: .combine)
        }
      }
    }
  }
}

private struct TakingBar: ViewModifier {
  let isShown: Bool
  let note: BarNote
  let finish: () -> Void

  func body(content: Content) -> some View {
    if isShown {
      content.bottomBar(note: note) {
        Button(action: finish) {
          Text(
            "Done", tableName: "Teacher",
            comment: "[button] Ends what a person was doing and closes it.")
        }
        .buttonStyle(.mainAction)
      }
    } else {
      content
    }
  }
}

private struct SaidRow: View {
  let name: String
  let quick: [RollCode]
  let reason: RollCode?
  let code: String?
  let languages: [String]
  let hasReasons: Bool
  let pick: (RollCode) -> Void
  let why: () -> Void

  var body: some View {
    AccessibilityStack(spacing: 8, stackedSpacing: 8) {
      Text(verbatim: name)
        .typeStyle(.rowTitle)
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: .leading)

      FlowLayout(spacing: 8) {
        ForEach(quick, id: \.key) { one in
          ToggleChip(Text(verbatim: one.name(in: languages)), isOn: one.key == code) { pick(one) }
        }

        if hasReasons {
          ToggleChip(
            reason.map { Text(verbatim: $0.name(in: languages)) }
              ?? Text(
                "Why…", tableName: "Teacher",
                comment: "Opens the other reasons a student isn't in class."),
            isOn: reason != nil, action: why)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .layoutPriority(1)
    }
  }
}

private struct WhySheet: View {
  @Environment(\.dismiss) private var dismiss

  let roll: Roll
  let student: Roll.Student
  let code: RollCode?
  let pick: (RollCode) -> Void

  var body: some View {
    DetailsSheet(title: Text(verbatim: student.name.full)) {
      if let told = student.told, told.comesLater || told.words != nil {
        VStack(alignment: .leading, spacing: 4) {
          if told.comesLater { Text(StudentFace.comingLater).typeStyle(.rowTitle) }
          if let words = told.words { Text(verbatim: words).typeStyle(.body) }
        }
        .listBlock()
      }

      Section {
        ForEach(roll.reasons, id: \.key) { reason in
          ChoiceRow(isPicked: reason.key == code?.key) {
            pick(reason)
            dismiss()
          } words: {
            Text(verbatim: reason.name(in: roll.languages)).typeStyle(.rowTitle)
          }
        }
      }
    }
  }
}

private struct StudentFace: View {
  static let found = LocalizedStringResource(
    "Found", table: "Teacher",
    comment: "[status] A missing child was found somewhere at school.")

  static let comingLater = LocalizedStringResource(
    "Coming later", table: "Teacher", comment: "A family said their child comes later.")

  let student: Roll.Student
  let code: RollCode?
  let languages: [String]
  let action: () -> Void

  var body: some View {
    let isLate = code?.meaning == .late
    let isAway = !code.isHere

    FaceTile(
      id: student.personID, name: student.name, notes: TileNotes(alerts: student.alerts),
      tone: isLate ? .outline : isAway ? .solid : .plain, isOn: isAway,
      note: note(isAway: isAway),
      mark: isLate
        ? "clock" : isAway && student.isFound ? "checkmark" : student.told != nil ? "bubble" : nil,
      action: action)
  }

  private func note(isAway: Bool) -> String {
    [
      code?.name(in: languages),
      isAway && student.isFound ? String(localized: Self.found) : nil,
      student.told.map {
        $0.comesLater
          ? String(localized: Self.comingLater)
          : String(
            localized: "their family told the school", table: "Teacher",
            comment: "Said by VoiceOver after a student's name in the attendance list.")
      },
    ].compactMap(\.self).joined(separator: ", ")
  }
}

extension RollCode {
  func name(in languages: [String]) -> String { SchoolSubject.name(label, in: languages) }
}

extension Roll {
  /// What a tap in the bar says at once.
  fileprivate var quickCodes: [RollCode] {
    [codes.meaning(.unexcused), codes.meaning(.late)].compactMap(\.self)
  }

  fileprivate var reasons: [RollCode] {
    let quick = quickCodes
    return codes.filter { !quick.contains($0) }
  }

  fileprivate func name(of slot: Slot) -> String {
    if every == .session {
      return switch slot.slot {
      case 1: String(localized: "Morning", table: "Teacher")
      case 2: String(localized: "Afternoon", table: "Teacher")
      case 3: String(localized: "Evening", table: "Teacher")
      default: slot.slot.formatted()
      }
    }

    return [
      slot.starts.map(SchoolDay.time),
      slot.subjectName.map { SchoolSubject.name($0, in: languages) },
    ].compactMap(\.self).joined(separator: " ")
  }
}
