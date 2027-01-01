import SwiftUI
import ZoonkSchoolsAPI

/// The times a teacher offered, by the school's own clock. One tap picks and one books.
struct MeetingTimes: View {
  let times: Resource<OfferedTimes>
  let flow: AnswerFlow

  /// They have one and want another.
  @State private var isPicking = false

  var body: some View {
    Group {
      switch times.state {
      case .loaded(let offered):
        if let taken = offered.taken, !isPicking {
          BookedTime(taken: taken, timeZone: offered.timeZone, flow: flow, reread: reread) {
            isPicking = true
          }
        } else if offered.times.isEmpty {
          Text(
            "No times are left. Write to the teacher.", tableName: "Family",
            comment: "Every time a teacher offered for a meeting is taken."
          )
          .typeStyle(.reading)
        } else {
          TimePicking(offered: offered, isBusy: flow.doing != nil) { slotID in
            flow.book(slotID) {
              if flow.problem == nil { isPicking = false }
              await reread()
            }
          }
        }
      case .failed: PartNotRead(read: times)
      case .empty, .idle, .loading:
        ProgressView()
          .frame(maxWidth: .infinity, minHeight: 160)
      }
    }
    .loads(times, refreshable: false)
  }

  private func reread() async {
    await times.refresh()
  }
}

/// The one they have, with where it is, and what gives it back.
private struct BookedTime: View {
  let taken: OfferedTimes.TakenPayload
  let timeZone: String
  let flow: AnswerFlow
  let reread: () async -> Void
  let change: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      HStack(alignment: .firstTextBaseline, spacing: 16) {
        Image(systemName: "checkmark")
          .typeStyle(.section)
          .foregroundStyle(.success)
          .accessibilityHidden(true)

        VStack(alignment: .leading, spacing: 6) {
          Text(verbatim: SchoolDay.time(taken.startsAt, in: timeZone)).typeStyle(.pageTitle)
          Text(verbatim: SchoolDay.day(taken.startsAt, in: timeZone, inFull: true))
            .typeStyle(.reading)
          way
        }
        .fixedSize(horizontal: false, vertical: true)
      }

      FlowLayout(spacing: 8) {
        Button(action: change) { Text("Another time", tableName: "Family") }
          .buttonStyle(.outline)
          .onCover()
          .disabled(flow.doing != nil)

        BusyButton(isBusy: flow.doing == .taking(nil)) {
          flow.book(nil, then: reread)
        } label: {
          Text(
            "Can’t go", tableName: "Family", comment: "[button] Cancels a meeting with a teacher.")
        }
        .buttonStyle(.ghost)
      }
      .controlSize(.large)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var way: some View {
    let words = Label {
      if let named = taken.place, taken.how != .video {
        Text(verbatim: named)
      } else {
        Text(taken.how.words)
      }
    } icon: {
      Image(systemName: taken.how.symbol)
    }

    if taken.how == .video, let link = taken.place.flatMap({ URL(string: $0) }),
      link.scheme == "https"
    {
      Link(destination: link) { words.typeStyle(.reading).underline() }
    } else {
      words.typeStyle(.reading).foregroundStyle(.mutedForeground)
    }
  }
}

extension OfferedTimes.TakenPayload.HowPayload {
  fileprivate var words: LocalizedStringResource {
    switch self {
    case .phone:
      LocalizedStringResource("By phone", table: "Family", comment: "How a meeting happens.")
    case .video:
      LocalizedStringResource("By video", table: "Family", comment: "How a meeting happens.")
    case .inPerson, .unrecognized:
      LocalizedStringResource("At school", table: "Family", comment: "How a meeting happens.")
    }
  }

  fileprivate var symbol: String {
    switch self {
    case .phone: "phone"
    case .video: "video"
    case .inPerson, .unrecognized: "mappin.and.ellipse"
    }
  }
}

/// The times still free, by day.
private struct TimePicking: View {
  @ScaledMetric(relativeTo: .body) private var least = 92.0

  let offered: OfferedTimes
  let isBusy: Bool
  let book: (_ slotID: String) -> Void

  @State private var picked: String?

  /// One somebody else took while they looked is no longer theirs to book.
  private var current: String? {
    offered.times.contains { $0.id == picked } ? picked : nil
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 28) {
      ForEach(ways, id: \.self) { way in
        // Whether there's a trip to make comes before any hour.
        Label {
          Text(way.words)
        } icon: {
          Image(systemName: way.symbol)
        }
        .typeStyle(.stepHeading)

        ForEach(days(by: way), id: \.first?.id) { day($0) }
      }

      BusyButton(isBusy: isBusy) {
        if let current { book(current) }
      } label: {
        Text(
          "Book it", tableName: "Family",
          comment: "[button] Takes the picked time for a meeting.")
      }
      .buttonStyle(.mainAction)
      .buttonSizing(.flexible)
      .controlSize(.extraLarge)
      .disabled(current == nil && !isBusy)
    }
  }

  private var ways: [OfferedTimes.TakenPayload.HowPayload] {
    offered.times.reduce(into: []) { ways, time in
      let way = Self.way(of: time)
      if !ways.contains(way) { ways.append(way) }
    }
  }

  private static func way(
    of time: OfferedTimes.TimesPayloadPayload
  ) -> OfferedTimes.TakenPayload.HowPayload {
    .init(rawValue: time.how.rawValue) ?? .inPerson
  }

  private func days(by way: OfferedTimes.TakenPayload.HowPayload) -> [[MeetingSlot]] {
    MeetingSlot.byDay(
      offered.times.filter { Self.way(of: $0) == way }
        .map { MeetingSlot(id: $0.id, startsAt: $0.startsAt) },
      timeZone: offered.timeZone)
  }

  @ViewBuilder private func day(_ slots: [MeetingSlot]) -> some View {
    if let first = slots.first {
      VStack(alignment: .leading, spacing: 12) {
        Text(verbatim: SchoolDay.day(first.startsAt, in: offered.timeZone, inFull: true))
          .sectionTitleStyle()

        LazyVGrid(columns: [GridItem(.adaptive(minimum: least), spacing: 12)], spacing: 12) {
          ForEach(slots) { slot in
            let isPicked = slot.id == current

            Button {
              picked = slot.id
            } label: {
              Text(verbatim: SchoolDay.time(slot.startsAt, in: offered.timeZone))
                .typeStyle(.stepHeading.weight(.semibold).monospacedDigit())
                .foregroundStyle(Color(isPicked ? .background : .foreground))
                .frame(maxWidth: .infinity, minHeight: 52)
                .background(
                  Color(isPicked ? .foreground : .background),
                  in: .rect(cornerRadius: Radius.lg, style: .continuous))
            }
            .buttonStyle(.press)
            .accessibilityAddTraits(isPicked ? .isSelected : [])
          }
        }
      }
    }
  }
}
