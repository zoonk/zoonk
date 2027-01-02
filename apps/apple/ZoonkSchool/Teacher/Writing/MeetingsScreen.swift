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
  @State private var offering: Offer?
  @State private var wasOffered = false

  let schoolID: String

  private let title = LocalizedStringResource(
    "When can you meet families?", table: "Teacher",
    comment: "Asks a teacher which hours they can talk with families in.")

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
          offering = Offer(hours: picked)
        } label: {
          Text(
            "Offer \(picked.count) hours", tableName: "Teacher",
            comment:
              "[button] A teacher goes on with the hours they can meet families, to send them.")
        }
        .buttonStyle(.mainAction)
      }
    }
    .presentsSheet(item: $offering) { offer in
      OfferTimes(schoolID: schoolID, hours: offer.hours, today: now.day) {
        if offer.hours != nil { picked = [] }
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
        VStack(alignment: .leading, spacing: 12) {
          MeetingWeek(
            week: MeetingWeekDays(
              now: now, weeksAhead: weeksAhead, after: firstHour,
              meetings: times.map { $0.hour(in: zone) }),
            times: times.map { ($0.hour(in: zone), $0) }, picked: picked,
            goBack: weeksAhead > 0 ? { weeksAhead -= 1 } : nil, goOn: { weeksAhead += 1 },
            press: { picked.formSymmetricDifference([$0]) }, open: { opened = $0 })
          Button {
            offering = Offer(hours: nil)
          } label: {
            OfferTimes.otherHours
          }
          .buttonStyle(.outline)
        }
        .listBlock()
      }
    }
  }

  private var now: WeekHour { WeekHour(at: dependencies.clock.now, in: zone) }

  /// The one their classes are over by.
  private var firstHour: Int {
    let ends = (dependencies.today.teacher.value?.meetings ?? [])
      .filter { $0.schoolId == schoolID }.compactMap { $0.ends?.split(separator: ":") }
      .compactMap { parts in
        parts.first.flatMap { Int($0) }.map { $0 + (parts.last == "00" ? 0 : 1) }
      }
    return min(18, ends.max() ?? 14)
  }
}

/// The hours they pressed, or some the week doesn't show.
private struct Offer: Identifiable {
  /// As they were pressed, so the sheet says them until it's gone.
  let hours: Set<WeekHour>?
  var id: Bool { hours == nil }
}

extension WeekHour {
  fileprivate init(at moment: Date, in zone: String) {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: zone) ?? .gmt
    self.init(
      day: PlanDate.today(moment, in: calendar.timeZone),
      hour: calendar.component(.hour, from: moment))
  }
}

extension OfferedMeeting {
  fileprivate static var stillFree: String {
    String(localized: "Still free", table: "Teacher", comment: "A time nobody took.")
  }

  fileprivate func hour(in zone: String) -> WeekHour { WeekHour(at: startsAt, in: zone) }
}

/// A week by the hour. An empty hour is pressed to offer it, and one with somebody in it opens.
private struct MeetingWeek: View {
  let week: MeetingWeekDays
  let times: [(hour: WeekHour, time: OfferedMeeting)]
  let picked: Set<WeekHour>
  /// Nil on the first week.
  let goBack: (() -> Void)?
  let goOn: () -> Void
  let press: (WeekHour) -> Void
  let open: (WeekHour) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      WeekSteps(before: goBack, after: goOn).frame(maxWidth: .infinity, alignment: .trailing)

      Grid(horizontalSpacing: 6, verticalSpacing: 6) {
        GridRow {
          Color.clear.frame(width: 56, height: 1)
          ForEach(week.days, id: \.self) { day in
            Text(verbatim: heading(day))
              .typeStyle(.meta.weight(.medium))
              .dynamicTypeSize(...DynamicTypeSize.large)
              .multilineTextAlignment(.center)
              .frame(maxWidth: .infinity)
          }
        }
        ForEach(week.hours, id: \.self) { hour in
          GridRow(alignment: .top) {
            // All of them with AM or PM where one needs it, as the last one does.
            Text(verbatim: PlanDate.timeOfDay(minutes: hour * 60))
              .typeStyle(.data)
              .dynamicTypeSize(...DynamicTypeSize.large)
              .foregroundStyle(.mutedForeground)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
              .frame(width: 56, alignment: .leading)
              .padding(.top, 4)
            ForEach(week.days, id: \.self) { day in
              let one = WeekHour(day: day, hour: hour)
              cell(one, times.filter { $0.hour == one }.map(\.time))
            }
          }
        }
      }
    }
  }

  /// The date on a line of its own.
  private func heading(_ day: String) -> String {
    dayWords(day).replacing(", ", with: ",\n")
  }

  private func dayWords(_ day: String) -> String {
    PlanDate.format(day, .row, today: day, weekday: true, year: .never)
  }

  private func cell(_ hour: WeekHour, _ here: [OfferedMeeting]) -> some View {
    let isPicked = picked.contains(hour)
    let coming = here.filter { $0.childId != nil }
    let who =
      here.isEmpty ? [] : coming.isEmpty ? [OfferedMeeting.stillFree] : coming.compactMap(\.child)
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
        } else if !here.isEmpty, coming.isEmpty {
          Image(systemName: "envelope").foregroundStyle(.successText)
        } else {
          FlowLayout(spacing: 2, rowAlignment: .center) {
            ForEach(coming, id: \.id) { one in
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
    .disabled(here.isEmpty && week.hasBegun(hour))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: ([when] + who).joined(separator: ", ")))
    .accessibilityAddTraits(isPicked ? [.isButton, .isSelected] : .isButton)
    .accessibilityAction(.default) { if here.isEmpty { press(hour) } else { open(hour) } }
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
      time.child ?? OfferedMeeting.stillFree,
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
  @State private var own: OwnHours
  @State private var offering = OneChange()

  let schoolID: String
  /// Nil to say them here, where the week doesn't show them.
  let hours: Set<WeekHour>?
  let offered: () -> Void

  static var otherHours: Text {
    Text(
      "Other hours", tableName: "Teacher",
      comment:
        "[button] A day and hours a teacher can meet families in, which the week on the page doesn't show. It's also the title of what it opens."
    )
  }

  init(schoolID: String, hours: Set<WeekHour>?, today: String, offered: @escaping () -> Void) {
    self.schoolID = schoolID
    self.hours = hours
    self.offered = offered
    _own = State(initialValue: OwnHours(today: today))
  }

  private var title: Text {
    guard let hours else { return Self.otherHours }
    return Text(
      "\(hours.count) hours", tableName: "Teacher",
      comment: "How many hours a teacher can meet families in.")
  }

  var body: some View {
    let list = dependencies.teacher.classes.lists[schoolID]
    let classes = list.value?.classes ?? []
    let chosen = classes.first { $0.id == classID } ?? classes.first

    DetailsSheet(
      title: title, note: note
    ) {
      if hours == nil { Section { OwnHoursFields(own: $own).listBlock() } }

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
          comment:
            "[to-class] On a button. A teacher sends the hours they can meet to a class, such as 7B."
        )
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
      evenings: (hours?.evenings ?? [own.evening]).map {
        .init(day: $0.day, ends: $0.ends, starts: $0.starts)
      },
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

/// A day and hours the week doesn't show: a Saturday, or from half past six. Read and picked in GMT,
/// since a school's day is the same one wherever its teacher is.
private struct OwnHours {
  let days: PartialRangeFrom<Date>
  var day: Date
  var starts: Date { didSet { ends = min(starts + oldValue.distance(to: ends), lastMinute) } }
  var ends: Date

  init(today: String) {
    days = (PlanDate.date(today) ?? .now)...
    day = PlanDate.date(MeetingWeekDays.saturday(after: today)) ?? .now
    starts = Date(timeIntervalSince1970: 9 * 3600)
    ends = Date(timeIntervalSince1970: 10 * 3600)
  }

  private var lastMinute: Date { Date(timeIntervalSince1970: 86_340) }

  /// A talk fits in it.
  var laterTimes: ClosedRange<Date> { min(starts + 600, lastMinute)...lastMinute }

  var evening: Evening {
    Evening(
      day: PlanDate.isoDate(day), from: Int(starts.timeIntervalSince1970) / 60,
      to: Int(ends.timeIntervalSince1970) / 60)
  }
}

private struct OwnHoursFields: View {
  @Binding var own: OwnHours

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      DatePicker(selection: $own.day, in: own.days, displayedComponents: .date) {
        Text("Day", tableName: "Teacher")
      }
      Divider()
      DatePicker(selection: $own.starts, displayedComponents: .hourAndMinute) {
        Text("Starts", tableName: "Teacher")
      }
      Divider()
      DatePicker(selection: $own.ends, in: own.laterTimes, displayedComponents: .hourAndMinute) {
        Text("Ends", tableName: "Teacher")
      }
    }
    .typeStyle(.rowTitle)
    .environment(\.timeZone, .gmt)
  }
}
