import SwiftUI
import ZoonkSchoolsAPI

/// When a teacher can meet families: an hour pressed is one they offer, and a face is who comes.
struct MeetingsPage: SchoolPage {
  let schoolID: String

  var failureScreen: FailureScreen { .messages }
  var screen: some View { MeetingsScreen(schoolID: schoolID) }
}

private struct MeetingsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @State private var weeksAhead = 0
  @State private var picked: Set<WeekHour> = []
  @State private var opened: WeekHour?
  @State private var isOffering = false
  @State private var wasOffered = false

  let schoolID: String

  private let title = LocalizedStringResource(
    "Meetings", table: "Teacher",
    comment: "[families] When a teacher meets students' families, one after another.")

  private var zone: String {
    sessions.current?.who.schools.first { $0.id == schoolID }?.timeZone ?? TimeZone.gmt.identifier
  }

  var body: some View {
    let writing = dependencies.teacher.writing
    let today = dependencies.today.teacher

    Group {
      switch writing.meetings.state {
      case .loaded(let all): week(all.filter { $0.schoolId == schoolID })
      case .failed, .empty: PageNotRead(writing.meetings)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(String(localized: title))
    .bottomBar(note: note) {
      if !picked.isEmpty {
        Button {
          isOffering = true
        } label: {
          Text(
            "Offer \(picked.count) hours", tableName: "Teacher",
            comment:
              "[button] A teacher goes on with the hours they can meet families, to send them.")
        }
        .buttonStyle(.mainAction)
      }
    }
    .presentsSheet(isPresented: $isOffering) {
      OfferTimes(schoolID: schoolID, hours: picked) {
        picked = []
        wasOffered = true
      }
    }
    .presentsSheet(item: $opened) { MeetingsOfHour(hour: $0, schoolID: schoolID, zone: zone) }
    .task(id: wasOffered) {
      guard wasOffered, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
      wasOffered = false
    }
    .onVisitEnd { wasOffered = false }
    .loads(writing.meetings, today)
  }

  private var note: BarNote? {
    wasOffered
      ? BarNote(
        LocalizedStringResource("Families can pick a time now", table: "Teacher"), tone: .status,
        reports: nil) : nil
  }

  private func week(_ times: OfferedMeetings) -> some View {
    ZoonkList {
      Section { ThingHead(String(localized: title), art: .kind(.plan)) }
      Section {
        MeetingWeek(
          firstHour: firstHour, from: from, times: times.map { ($0.hour(in: zone), $0) },
          picked: picked, goBack: weeksAhead > 0 ? { weeksAhead -= 1 } : nil,
          goOn: { weeksAhead += 1 }, press: { picked.formSymmetricDifference([$0]) },
          open: { opened = $0 }
        )
        .listBlock()
      }
    }
  }

  /// Tomorrow, or so many weeks after it.
  private var from: String {
    let today = PlanDate.today(
      dependencies.clock.now, in: TimeZone(identifier: zone) ?? .gmt)
    let day = (PlanDate.date(today) ?? .now).addingTimeInterval(
      Double(1 + weeksAhead * 7) * 86_400)
    return PlanDate.isoDate(day)
  }

  /// The one their classes are over by. The hours before it are a press away.
  private var firstHour: Int {
    let ends = (dependencies.today.teacher.value?.meetings ?? [])
      .filter { $0.schoolId == schoolID }.compactMap { $0.ends?.split(separator: ":") }
      .compactMap { parts in
        parts.first.flatMap { Int($0) }.map { $0 + (parts.last == "00" ? 0 : 1) }
      }
    return min(18, ends.max() ?? 14)
  }
}

extension WeekHour: @retroactive Identifiable {
  public var id: Self { self }
}

extension OfferedMeeting {
  fileprivate func hour(in zone: String) -> WeekHour {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: zone) ?? .gmt
    return WeekHour(
      day: PlanDate.today(startsAt, in: calendar.timeZone),
      hour: calendar.component(.hour, from: startsAt))
  }
}

/// Five days by the hour. An empty hour is pressed to offer it, and one with somebody in it opens.
private struct MeetingWeek: View {
  private static let days = 5
  /// When schools meet families. Whatever they have outside of it widens the week.
  private static let earliest = 7
  private static let latest = 20

  @State private var showsAll = false

  let firstHour: Int
  let from: String
  let times: [(hour: WeekHour, time: OfferedMeeting)]
  let picked: Set<WeekHour>
  /// Nil on the first week.
  let goBack: (() -> Void)?
  let goOn: () -> Void
  let press: (WeekHour) -> Void
  let open: (WeekHour) -> Void

  var body: some View {
    let days = workDays
    let shown = times.filter { days.contains($0.hour.day) }
    let hours = shown.map(\.hour.hour)
    let first = min(showsAll ? Self.earliest : firstHour, hours.min() ?? 24)
    let last = max(Self.latest, hours.max() ?? 0)

    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 4) {
        Spacer()
        arrow("chevron.backward", Text("Previous week", tableName: "Teacher")) { goBack?() }
          .disabled(goBack == nil)
        arrow("chevron.forward", Text("Next week", tableName: "Teacher"), goOn)
      }

      Grid(horizontalSpacing: 6, verticalSpacing: 6) {
        GridRow {
          Color.clear.frame(width: 44, height: 1)
          ForEach(days, id: \.self) { day in
            Text(verbatim: dayWords(day))
              .typeStyle(.meta.weight(.medium))
              .multilineTextAlignment(.center)
              .frame(maxWidth: .infinity)
          }
        }
        ForEach(first...last, id: \.self) { hour in
          GridRow(alignment: .top) {
            Text(verbatim: PlanDate.clockTime(minutes: hour * 60))
              .typeStyle(.data)
              .dynamicTypeSize(...DynamicTypeSize.large)
              .foregroundStyle(.mutedForeground)
              .frame(width: 44, alignment: .leading)
              .padding(.top, 4)
            ForEach(days, id: \.self) { day in
              let one = WeekHour(day: day, hour: hour)
              cell(one, shown.filter { $0.hour == one }.map(\.time))
            }
          }
        }
      }

      if first > Self.earliest {
        Button {
          showsAll = true
        } label: {
          Text(
            "Other hours", tableName: "Teacher",
            comment: "[button] Shows the hours of a day before the ones a teacher can pick.")
        }
        .buttonStyle(.ghost.onEdge(.leading))
      }
    }
  }

  /// The next days somebody works, from one on.
  private var workDays: [String] {
    guard let first = PlanDate.date(from) else { return [] }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    return (0..<Self.days + 2).map { first.addingTimeInterval(Double($0) * 86_400) }
      .filter { ![1, 7].contains(calendar.component(.weekday, from: $0)) }
      .prefix(Self.days).map(PlanDate.isoDate)
  }

  private func dayWords(_ day: String) -> String {
    PlanDate.format(day, .row, today: day, weekday: true, year: .never)
  }

  private func cell(_ hour: WeekHour, _ here: [OfferedMeeting]) -> some View {
    let isPicked = picked.contains(hour)
    let who = here.compactMap(\.child)
    let when = "\(dayWords(hour.day)), \(PlanDate.clockTime(minutes: hour.hour * 60))"

    return Button {
      if here.isEmpty { press(hour) } else { open(hour) }
    } label: {
      ZStack {
        RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
          .fill(
            isPicked
              ? Color(.foreground)
              : here.isEmpty ? Color.muted.opacity(0.6) : Color.success.opacity(0.15))
        if isPicked {
          Image(systemName: "checkmark").foregroundStyle(Color(.background))
        } else {
          FlowLayout(spacing: 2, rowAlignment: .center) {
            ForEach(here.filter { $0.childId != nil }, id: \.id) { one in
              PersonFace(
                person: FacePerson(id: one.childId ?? one.id, name: one.child ?? ""), size: 26)
            }
          }
          .padding(2)
        }
      }
      .frame(maxWidth: .infinity, minHeight: 52)
      .contentShape(.rect)
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: ([when] + who).joined(separator: ", ")))
    .accessibilityAddTraits(isPicked ? [.isButton, .isSelected] : .isButton)
    .accessibilityAction(.default) { if here.isEmpty { press(hour) } else { open(hour) } }
  }

  private func arrow(_ symbol: String, _ label: Text, _ action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Label {
        label
      } icon: {
        Image(systemName: symbol)
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.ghost.icon)
    .controlSize(.large)
  }
}

/// Every time that starts in one hour: who comes, and what takes it out.
private struct MeetingsOfHour: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var cancelling = OneChange()

  let hour: WeekHour
  let schoolID: String
  let zone: String

  var body: some View {
    let writing = dependencies.teacher.writing
    let all: OfferedMeetings = writing.meetings.value ?? []
    let times = all.filter { $0.schoolId == schoolID && $0.hour(in: zone) == hour }

    DetailsSheet(title: Text(verbatim: day), note: note) {
      Section {
        ForEach(times, id: \.id) { row($0) }
      }
    } footer: {
      EmptyView()
    }
    .onChange(of: times.isEmpty) { if times.isEmpty { dismiss() } }
    .onDisappear { cancelling.leave() }
  }

  private var day: String {
    PlanDate.format(hour.day, .sentence, today: hour.day, weekday: true)
      .labelCased(.appLanguage)
  }

  private var note: BarNote? {
    cancelling.problem == nil
      ? nil : BarNote(LocalizedStringResource("That didn’t save. Try again.", table: "Teacher"))
  }

  private func row(_ time: OfferedMeeting) -> some View {
    ListRow(
      time.child
        ?? String(localized: "Still free", table: "Teacher", comment: "A time nobody took."),
      description: time.takenBy.map { Text(verbatim: $0) }, stackedLeadingSpacing: 2,
      valuePart: .declared
    ) {
      HStack(spacing: 12) {
        Text(verbatim: SchoolDay.time(time.startsAt, in: zone))
          .typeStyle(.rowTitle.monospacedDigit())
          .foregroundStyle(Color(.foreground))
          .frame(minWidth: 64, alignment: .leading)
        if let id = time.childId, let child = time.child {
          PersonFace(person: FacePerson(id: id, name: child), size: 36)
        }
      }
    } trailing: {
      BusyButton(isBusy: cancelling.running == time.id) {
        let writing = dependencies.teacher.writing
        cancelling.run(time.id, time.id) { key in await writing.cancel(time.id, key: key) }
      } label: {
        Text(
          "Take out", tableName: "Teacher",
          comment: "[button] A teacher stops offering a time to meet a family.")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
      .disabled(cancelling.running != nil && cancelling.running != time.id)
    }
  }
}

/// Whom the hours are for, how long each talk is and where, all filled in already.
private struct OfferTimes: View {
  /// How a meeting happens.
  private enum Way: CaseIterable {
    case inPerson, phone, video
  }

  private static let lengths = [10, 15, 20, 30]
  private static let mostLetters = 300

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss
  @State private var classID: String?
  @State private var minutes = OfferTimes.lengths[0]
  @State private var way = Way.inPerson
  @State private var place = ""
  @State private var offering = OneChange()

  let schoolID: String
  let hours: Set<WeekHour>
  let offered: () -> Void

  var body: some View {
    let list = dependencies.teacher.classes.lists[schoolID]
    let classes = list.value?.classes ?? []
    let chosen = classes.first { $0.id == classID } ?? classes.first

    DetailsSheet(
      title: Text(
        "\(hours.count) hours", tableName: "Teacher",
        comment: "How many hours a teacher can meet families in."), note: note
    ) {
      Section {
        if classes.count > 1 {
          ChipChoices(title: Text("Class", tableName: "Teacher")) {
            ForEach(classes, id: \.id) { one in
              ToggleChip(isOn: one.id == chosen?.id, kind: .one) {
                classID = one.id
              } label: {
                Text(verbatim: one.name)
              }
            }
          }
          .listBlock()
        }
      }

      Section {
        ChipChoices(title: Text("Each talk", tableName: "Teacher")) {
          ForEach(Self.lengths, id: \.self) { length in
            ToggleChip(isOn: length == minutes, kind: .one) {
              minutes = length
            } label: {
              Text(
                "\(length) min", tableName: "Teacher", comment: "So many minutes, short.")
            }
          }
        }
        .listBlock()
      }

      Section {
        ChipChoices(title: Text("How", tableName: "Teacher", comment: "How a meeting happens.")) {
          ForEach(Way.allCases, id: \.self) { one in
            ToggleChip(isOn: one == way, kind: .one) {
              way = one
            } label: {
              words(for: one)
            }
          }
        }
        .listBlock()
      }

      Section {
        if way != .phone {
          LineField(
            text: $place,
            title: way == .video
              ? Text("Video link", tableName: "Teacher") : Text("Room", tableName: "Teacher"),
            limit: Self.mostLetters, capitalization: way == .video ? .never : .sentences,
            keyboard: way == .video ? .URL : .default
          )
          .listBlock()
        }
      }
    } footer: {
      BusyButton(isBusy: offering.running != nil) {
        if let chosen { offer(to: chosen.id) }
      } label: {
        Text(
          "Send to \(chosen?.name ?? "")", tableName: "Teacher",
          comment: "[button] A teacher sends the hours they can meet to a class, such as 7B.")
      }
      .buttonStyle(.mainAction)
      .disabled(chosen == nil || (way == .video && trimmedPlace.isEmpty))
    }
    .loads(list, refreshable: false)
    .onDisappear { offering.leave() }
  }

  private var trimmedPlace: String { place.trimmingCharacters(in: .whitespacesAndNewlines) }

  private var note: BarNote? {
    offering.problem.map { problem in
      switch problem.reason {
      case "needsLink":
        BarNote(LocalizedStringResource("Paste the video’s link", table: "Teacher"))
      case "noTimes":
        BarNote(
          LocalizedStringResource("No time fits there. Look at the hours again.", table: "Teacher"))
      default:
        BarNote(LocalizedStringResource("That didn’t save. Try again.", table: "Teacher"))
      }
    }
  }

  private func words(for way: Way) -> Text {
    switch way {
    case .inPerson: Text("At school", tableName: "Teacher", comment: "How a meeting happens.")
    case .phone: Text("By phone", tableName: "Teacher", comment: "How a meeting happens.")
    case .video: Text("By video", tableName: "Teacher", comment: "How a meeting happens.")
    }
  }

  private func offer(to classID: String) {
    let how: MeetingsToOffer.HowPayload =
      switch way {
      case .inPerson: .inPerson
      case .phone: .phone
      case .video: .video
      }
    let times = MeetingsToOffer(
      classId: classID,
      evenings: hours.evenings.map { .init(day: $0.day, ends: $0.ends, starts: $0.starts) },
      how: how, minutes: minutes, note: "",
      place: way == .phone || trimmedPlace.isEmpty ? nil : trimmedPlace)
    let writing = dependencies.teacher.writing

    offering.run("offer", times) { key in
      await writing.offer(times, key: key)
    } then: { _ in
      offered()
      dismiss()
    }
  }
}
