import SwiftUI
import ZoonkSchoolsAPI

/// A teacher's talks with the families of one school: who comes when, and the times still free.
struct MeetingsPage: SchoolPage {
  let schoolID: String

  var failureScreen: FailureScreen { .messages }
  var screen: some View { MeetingsScreen(schoolID: schoolID) }
}

private struct MeetingsScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolSessions.self) private var sessions
  @Environment(\.stacksContent) private var isStacked
  @State private var cancelling = OneChange()
  @State private var isOffering = false
  @State private var wasOffered = false

  let schoolID: String

  private let title = LocalizedStringResource(
    "Meetings", table: "Teacher",
    comment: "[families] When a teacher meets students' families, one after another.")

  var body: some View {
    let writing = dependencies.teacher.writing
    let zone =
      sessions.current?.who.schools.first { $0.id == schoolID }?.timeZone ?? TimeZone.gmt.identifier

    Group {
      switch writing.meetings.state {
      case .loaded(let all): times(all.filter { $0.schoolId == schoolID }, in: zone)
      case .failed, .empty: PageNotRead(writing.meetings)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(String(localized: title))
    .bottomBar(note: note) {}
    .presentsSheet(isPresented: $isOffering) {
      OfferTimes(schoolID: schoolID, timeZone: zone) { wasOffered = true }
    }
    .task(id: wasOffered) {
      guard wasOffered, (try? await Task.sleep(for: .seconds(8))) != nil else { return }
      wasOffered = false
    }
    .onVisitEnd {
      cancelling.leave()
      wasOffered = false
    }
    .loads(writing.meetings)
  }

  private var note: BarNote? {
    if cancelling.problem != nil {
      return BarNote(LocalizedStringResource("That didn’t save. Try again.", table: "Teacher"))
    }

    return wasOffered
      ? BarNote(
        LocalizedStringResource("Families can pick a time now", table: "Teacher"), tone: .status,
        reports: nil) : nil
  }

  private func times(_ times: OfferedMeetings, in zone: String) -> some View {
    let days = Dictionary(grouping: times) {
      PlanDate.today($0.startsAt, in: TimeZone(identifier: zone) ?? .gmt)
    }

    return ZoonkList {
      Section {
        PageHeader(title).listBlock()
      }

      Section { offerButton(isFirst: times.isEmpty).listBlock() }

      ForEach(days.keys.sorted(), id: \.self) { day in
        Section {
          ForEach(days[day] ?? [], id: \.id) { row($0, in: zone) }
        } header: {
          SectionTitle(Text(verbatim: PlanDate.text(day, today: day, weekday: true)))
        }
      }
    }
  }

  private func offerButton(isFirst: Bool) -> some View {
    Button {
      isOffering = true
    } label: {
      Label {
        Text(
          "Offer times", tableName: "Teacher",
          comment: "[button] A teacher says when they can meet.")
      } icon: {
        Image(systemName: "plus")
      }
    }
    .buttonStyle(isFirst ? .mainAction : .outline)
  }

  private func row(_ time: OfferedMeetings.Element, in zone: String) -> some View {
    ListRow(
      time.child
        ?? String(localized: "Still free", table: "Teacher", comment: "A time nobody took."),
      description: time.takenBy.map { Text(verbatim: $0) }, stackedLeadingSpacing: 2,
      valuePart: .declared
    ) {
      DayDetail(words: SchoolDay.time(time.startsAt, in: zone))
        .frame(minWidth: 72, alignment: .leading)
    } trailing: {
      BusyButton(isBusy: cancelling.running == time.id) {
        let writing = dependencies.teacher.writing
        cancelling.run(time.id, time.id) { key in await writing.cancel(time.id, key: key) }
      } label: {
        Label {
          Text("Take this time out", tableName: "Teacher")
        } icon: {
          Image(systemName: "xmark")
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.ghost.icon.onEdge(isStacked ? .leading : .trailing))
      .disabled(cancelling.running != nil)
    }
  }
}

/// An evening, how long each talk is and where, said once. Every family of the class gets to pick.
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
  @State private var day: Date
  /// Minutes of the school's day.
  @State private var starts = OfferTimes.hour(18)
  @State private var ends = OfferTimes.hour(20)
  @State private var minutes = OfferTimes.lengths[0]
  @State private var way = Way.inPerson
  @State private var place = ""
  @State private var offering = OneChange()

  private let schoolID: String
  private let firstDay: Date
  private let offered: () -> Void

  init(schoolID: String, timeZone: String, offered: @escaping () -> Void) {
    self.schoolID = schoolID
    self.offered = offered
    let today = PlanDate.today(in: TimeZone(identifier: timeZone) ?? .gmt)
    let tomorrow = (PlanDate.date(today) ?? .now).addingTimeInterval(24 * 60 * 60)
    firstDay = tomorrow
    _day = State(initialValue: tomorrow)
  }

  var body: some View {
    let list = dependencies.teacher.classes.lists[schoolID]
    let classes = list.value?.classes ?? []
    let chosen = classID ?? classes.first?.id

    DetailsSheet(title: Text("Talk with families", tableName: "Teacher"), note: note) {
      Section {
        if classes.count > 1 {
          Picker(
            selection: Binding {
              chosen
            } set: {
              classID = $0
            }
          ) {
            ForEach(classes, id: \.id) { Text(verbatim: $0.name).tag(String?.some($0.id)) }
          } label: {
            Text("Class", tableName: "Teacher")
          }
          .listBlock()
        }
      }

      Section {
        VStack(alignment: .leading, spacing: 12) {
          DatePicker(
            selection: $day, in: firstDay...firstDay.addingTimeInterval(365 * 24 * 60 * 60),
            displayedComponents: .date
          ) { Text("Day", tableName: "Teacher") }
          DatePicker(selection: $starts, displayedComponents: .hourAndMinute) {
            Text("Starts", tableName: "Teacher", comment: "The hour the meetings start.")
          }
          DatePicker(selection: $ends, displayedComponents: .hourAndMinute) {
            Text("Ends", tableName: "Teacher", comment: "The hour the meetings end.")
          }
        }
        // A school's day and its hours are its own, wherever its teacher is.
        .environment(\.timeZone, .gmt)
        .typeStyle(.rowTitle)
        .listBlock()
      }

      Section {
        ChipChoices(title: Text("Each talk", tableName: "Teacher")) {
          ForEach(Self.lengths, id: \.self) { length in
            ToggleChip(isOn: length == minutes, kind: .one) {
              minutes = length
            } label: {
              Text(verbatim: PlanDate.exactDuration(seconds: length * 60))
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
        if let chosen { offer(to: chosen) }
      } label: {
        Text(
          "Ask families", tableName: "Teacher", comment: "[button] Asks families to pick a time.")
      }
      .buttonStyle(.mainAction)
      .disabled(chosen == nil || starts >= ends || (way == .video && trimmedPlace.isEmpty))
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
      evenings: [
        .init(day: PlanDate.isoDate(day), ends: Self.wire(ends), starts: Self.wire(starts))
      ], how: how, minutes: minutes, note: "",
      place: way == .phone || trimmedPlace.isEmpty ? nil : trimmedPlace)
    let writing = dependencies.teacher.writing

    offering.run("offer", times) { key in
      await writing.offer(times, key: key)
    } then: { _ in
      offered()
      dismiss()
    }
  }

  /// An hour of any day, in the calendar its picker shows.
  private static func hour(_ hour: Double) -> Date { Date(timeIntervalSince1970: hour * 60 * 60) }

  private static func wire(_ time: Date) -> String {
    let day = 24.0 * 60 * 60
    let seconds = time.timeIntervalSince1970.truncatingRemainder(dividingBy: day)
    return PlanDate.wireTime(minutes: Int((seconds < 0 ? seconds + day : seconds) / 60))
  }
}
