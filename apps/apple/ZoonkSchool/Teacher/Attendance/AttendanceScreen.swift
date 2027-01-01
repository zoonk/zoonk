import SwiftUI

/// Everyone starts here, and a tap says who isn't. Nothing counts until "Done", which this device
/// keeps first and then sends, so it takes three taps with a signal or without one.
struct AttendancePage: SchoolPage {
  let place: RollPlace
  /// Opened to go to another day.
  var picksDay = false

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .attendance }
  var screen: some View { AttendanceScreen(page: self) }
}

private struct AttendanceScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var model: AttendanceModel
  /// Here, since another day's faces are a view of their own.
  @State private var isPickingDay: Bool

  init(page: AttendancePage) {
    _model = State(initialValue: AttendanceModel(place: page.place))
    _isPickingDay = State(initialValue: page.picksDay)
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
            isOffline: roll.lastReadFailed, isPickingDay: $isPickingDay, model: model)
        case .failed, .empty:
          PageNotRead(roll)
        case .idle, .loading: PageLoading()
        }
      }
      .barTitleAfterHero(String(localized: RollView.title))
      .taskClose { CloseButton { dismiss() } }
    }
    .loads(roll)
  }
}

private struct RollView: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @Environment(\.stacksContent) private var isStacked
  @State private var isSayingWhy = false
  @State private var isReadingCards = false
  private let faceWidth = FaceWidth()

  let base: RollBase
  let isOffline: Bool
  @Binding var isPickingDay: Bool
  let model: AttendanceModel

  static let title = LocalizedStringResource(
    "Who’s away?", table: "Teacher", comment: "Over a class's faces, as a teacher takes attendance."
  )

  private var roll: Roll { base.roll }
  private var marks: RollMarks { model.marks(over: base) }
  private var mayTake: Bool { roll.isOpen && roll.canChange }
  private var picked: Roll.Student? { roll.students.first { $0.id == model.pickedID } }

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          roll.isOpen ? Self.title : Self.closedTitle, supporting: Text(verbatim: roll.className)
        ) {
          if roll.isOpen { away }
        }
        .listBlock()

        if let note { note.listBlock().rowInsets(.top, 8) }
        // With nothing to take there's no bar for it.
        if !mayTake, isOffline { health.listBlock().rowInsets(.top, 8) }
      }

      Section {
        if roll.isOpen {
          FaceGrid(faceWidth: faceWidth.value) {
            ForEach(roll.students) { student in
              StudentFace(
                student: student, alerts: model.alerts.onFace(of: student),
                code: roll.codes.of(marks[student.id]), languages: roll.languages
              ) {
                model.mark(
                  student.id, as: marks[student.id] == nil ? roll.codes.away : nil, over: base)
              }
              .disabled(!roll.canChange)
            }
          }
          .listBlock()
        } else {
          SchoolShelf {
            SchoolCover(
              .kind(.nothing), title: String(localized: "No class this day", table: "Teacher"),
              ground: .calm)
          }
          .listBlock()
        }
      }

      // Under the faces, which it would move as somebody is tapped.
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
    }
    .modifier(
      TakingBar(
        isShown: mayTake,
        note: BarNote {
          VStack(alignment: .leading, spacing: 8) {
            health
            said
          }
        }
      ) { finish() }
    )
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

      ToolbarItem(placement: .topBarTrailing) { when }
    }
    // The page was left open past midnight, or the school picked another lesson than this device did:
    // these were said of the one before.
    .onChange(of: RollPlace(classID: roll.classID, day: roll.day, slot: roll.slot?.slot)) {
      model.forgetTaps()
    }
    .presentsSheet(isPresented: isOffline ? .constant(false) : $isPickingDay) {
      PickDaySheet(
        title: Text("Another day", tableName: "Teacher"), day: roll.day,
        days: roll.daysSoFar
      ) { day in
        if day != roll.day { model.open(day: day) }
      }
    }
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

  private static let closedTitle = LocalizedStringResource("Attendance", table: "Teacher")

  /// Read by somebody who can't take it, who'd see a class where everybody came.
  private var note: Text? {
    roll.isOpen && !mayTake && !base.isTaken
      ? Text("Not taken yet", tableName: "Teacher").foregroundStyle(.mutedForeground) : nil
  }

  /// What everyone must know that came after the faces, or can't come with no signal.
  @ViewBuilder private var health: some View {
    if isOffline {
      let mark = Text(Image(systemName: "wifi.slash")).accessibilityLabel(Text(verbatim: ""))
      let words = Text(
        "Health alerts need the internet", tableName: "Teacher",
        comment:
          "On a teacher's attendance with no signal: what everyone must know about a child, such as an allergy, can't be shown."
      )
      Text("\(mark) \(words)").foregroundStyle(.warningText)
    }
    ForEach(model.alerts.late(in: roll), id: \.student.id) { late in
      AlertWords(
        words: [late.student.name.short, late.alerts.joined(separator: ", ")].joinedFacts(),
        style: .body)
    }
  }

  /// What day it is and, where a class takes attendance more than once, at what time.
  private var day: String {
    // Today goes without saying where a time says it better.
    let day =
      roll.day != roll.today || roll.every == .day
      ? PlanDate.format(roll.day, .row, today: roll.today, weekday: true, year: .never) : nil
    let slot = roll.every == .day ? nil : roll.slot.map(roll.name)
    return [day, slot].compactMap(\.self).filter { !$0.isEmpty }.joined(separator: " ")
  }

  /// A press goes to any other time or day. With no signal only today is on the device.
  @ViewBuilder private var when: some View {
    if isOffline {
      Text(verbatim: day).typeStyle(.body).foregroundStyle(.mutedForeground).fixedSize()
    } else {
      Menu {
        if roll.slots.count > 1 {
          ForEach(roll.slots, id: \.slot) { slot in
            Toggle(isOn: isOpen(slot)) {
              Text(verbatim: roll.name(of: slot))
              if slot.isTaken {
                Text(
                  verbatim: String(
                    localized: "attendance taken", table: "Look",
                    comment: "Said by a screen reader after a class's name."
                  ).labelCased(.appLanguage))
              }
            }
          }
          Divider()
        }
        Button {
          isPickingDay = true
        } label: {
          Label {
            Text("Another day", tableName: "Teacher")
          } icon: {
            Image(systemName: "calendar")
          }
        }
      } label: {
        HStack(spacing: 6) {
          Text(verbatim: day).typeStyle(.rowTitle).lineLimit(1)
          Image(systemName: "chevron.up.chevron.down")
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
        .padding(.horizontal, 4)
      }
      .menuSwitches()
      .accessibilityLabel(
        Text("\(day), change", tableName: "Teacher", comment: "VoiceOver: a day and a time."))
    }
  }

  private func isOpen(_ slot: Roll.Slot) -> Binding<Bool> {
    Binding {
      slot.slot == roll.slot?.slot
    } set: { isPicked in
      // A press on the one that's open changes nothing, or it would take every tap back.
      if isPicked { model.open(day: roll.day, slot: slot.slot) }
    }
  }

  /// The answer to "Who's away?" in one number.
  private var away: some View {
    let of = roll.students.count
    let count = of - roll.countHere(marks)
    let said = String(
      localized: "\(count) of \(of) away", table: "Teacher",
      comment: "Said by a screen reader: how many students are away, of how many in the class.")

    return BigQuantity(count.formatted(), style: .heroTitle)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: said))
      .announcesStatus(said)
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
      } else if base.waiting?.wasTried == true {
        SavedOnDevice()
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
  let alerts: [String]
  let code: RollCode?
  let languages: [String]
  let action: () -> Void

  var body: some View {
    let isLate = code?.meaning == .late
    let isAway = !code.isHere

    FaceTile(
      id: student.personID, name: student.name, notes: TileNotes(alerts: alerts),
      tone: isLate ? .outline : isAway ? .solid : .plain, isOn: isAway,
      note: note(isAway: isAway),
      mark: isLate
        ? "clock" : isAway && student.isFound ? "checkmark" : student.told != nil ? "house" : nil,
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
