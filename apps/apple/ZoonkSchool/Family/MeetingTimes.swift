import SwiftUI
import ZoonkSchoolsAPI

/// The times a teacher offered, by the school's own clock. One tap picks and one books.
struct MeetingTimes: View {
  let times: Resource<OfferedTimes>
  let flow: AnswerFlow
  /// Opens what else they were asked, once they have a time.
  let next: (() -> Void)?

  /// They have one and want another.
  @State private var isPicking = false

  var body: some View {
    Group {
      switch times.state {
      case .loaded(let offered):
        if let taken = offered.taken, !isPicking || offered.times.isEmpty {
          VStack(alignment: .leading, spacing: 20) {
            BookedTime(
              taken: taken, timeZone: offered.timeZone, flow: flow, reread: reread,
              // Only while there's another one left to take.
              change: offered.times.isEmpty ? nil : { isPicking = true })
            NextQuestion(open: next)
          }
        } else if offered.times.isEmpty {
          Text(
            "No times are left. Write to the teacher.", tableName: "Family",
            comment: "Every time a teacher offered for a meeting is taken."
          )
          .typeStyle(.reading)
        } else {
          VStack(alignment: .leading, spacing: 12) {
            TimePicking(offered: offered, isBusy: flow.doing != nil) { slotID in
              flow.book(slotID) {
                if flow.problem == nil { isPicking = false }
                await reread()
              }
            }
            if offered.taken != nil {
              Button {
                isPicking = false
              } label: {
                Text(
                  "Keep the one I have", tableName: "Family",
                  comment:
                    "[button] A family has a time for a meeting and was looking at the others: goes back to the one they have."
                )
                .multilineTextAlignment(.leading)
              }
              .buttonStyle(.ghost.onEdge(.leading))
              .controlSize(.large)
              .disabled(flow.doing != nil)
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
  let change: (() -> Void)?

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
          MeetingPlaceLine(place: MeetingPlace(how: taken.how, place: taken.place))
            .typeStyle(.reading)
            .foregroundStyle(.mutedForeground)
        }
        .fixedSize(horizontal: false, vertical: true)
      }

      FlowLayout(spacing: 8) {
        if let change {
          Button(action: change) { Text("Another time", tableName: "Family") }
            .buttonStyle(.outline)
            .onCover()
            .disabled(flow.doing != nil)
        }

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
}

/// How and where a talk happens, such as "At school, Room 12": whether to drive there, before anybody
/// picks an hour.
struct MeetingPlace: Hashable {
  private let way: SchoolSchemas.MeetingWay
  private let place: String?

  init(how: SchoolSchemas.MeetingWay, place: String?) {
    way = how
    self.place = place.flatMap { $0.isEmpty ? nil : $0 }
  }

  /// Where a video opens, once it's booked.
  fileprivate var link: URL? {
    guard way == .video, let link = place.flatMap({ URL(string: $0) }), link.scheme == "https"
    else { return nil }
    return link
  }

  var words: String {
    let how =
      switch way {
      case .phone:
        String(localized: "By phone", table: "Family", comment: "How a meeting happens.")
      case .video:
        String(localized: "By video", table: "Family", comment: "How a meeting happens.")
      case .inPerson, .unrecognized:
        String(localized: "At school", table: "Family", comment: "How a meeting happens.")
      }

    return [how, way == .video ? nil : place].compactMap(\.self).joined(separator: ", ")
  }

  fileprivate var symbol: String {
    switch way {
    case .phone: "phone"
    case .video: "video"
    case .inPerson, .unrecognized: "mappin"
    }
  }
}

struct MeetingPlaceLine: View {
  let place: MeetingPlace

  var body: some View {
    let words = Label {
      Text(verbatim: place.words)
    } icon: {
      Image(systemName: place.symbol)
    }

    if let link = place.link {
      Link(destination: link) { words.underline() }
    } else {
      words
    }
  }
}

/// The times still free, by how and where they happen, and then by day.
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
      ForEach(places, id: \.self) { place in
        MeetingPlaceLine(place: place).typeStyle(.stepHeading)
        ForEach(days(at: place), id: \.first?.id) { day($0) }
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

  /// Each way and room they offered, in the order of its first time.
  private var places: [MeetingPlace] {
    offered.times.reduce(into: []) { places, time in
      let place = MeetingPlace(how: time.how, place: time.place)
      if !places.contains(place) { places.append(place) }
    }
  }

  private func days(at place: MeetingPlace) -> [[MeetingSlot]] {
    MeetingSlot.byDay(
      offered.times.filter { MeetingPlace(how: $0.how, place: $0.place) == place }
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
