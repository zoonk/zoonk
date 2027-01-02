import SwiftUI

extension StopKind {
  var words: String {
    switch self {
    case .lesson: String(localized: "Lesson", table: "Paths")
    case .practice:
      String(
        localized: "Practice", table: "Paths",
        comment: "[class-exercises] A few questions a teacher gives a class.")
    }
  }

  var picture: PictureKind {
    switch self {
    case .lesson: .lesson
    case .practice: .practice
    }
  }

  fileprivate var symbol: String {
    switch self {
    case .lesson: "book"
    case .practice: "puzzlepiece.extension"
    }
  }
}

/// What of an activity its picture shows.
struct ShownStop: Identifiable {
  let id: String
  let kind: StopKind
  let title: String
  let picture: String?
  var isDone = false
  var state = ProposedStop.State.ready

  init(_ stop: ProposedStop) {
    (id, kind, title, picture) = (stop.id, stop.kind, stop.title, stop.picture)
    state = stop.state
  }

  init(_ stop: GivenStop) {
    (id, kind, title, picture) = (stop.id, stop.kind, stop.title, stop.picture)
    isDone = stop.isDone
  }

  /// What its picture and its marks say, for VoiceOver.
  var words: String {
    let now: String? =
      switch state {
      case .making: StopLine.making
      case .missing:
        String(
          localized: "Not made yet", table: "Paths",
          comment: "Said by a screen reader after an activity nobody has written.")
      case .ready: isDone ? StopLine.done : nil
      }
    return ["\(kind.words): \(title)", now].compactMap(\.self).joined(separator: ", ")
  }
}

/// One activity by what it's about, with the mark of how it's done in its corner. Without color nobody
/// wrote it yet.
struct StopPicture: View {
  let stop: ShownStop
  var side: CGFloat = 64

  var body: some View {
    let mark = max(22, side * 0.44)
    let check = max(18, side * 0.31)

    ArtView(
      art: .picture(stop.picture, fallback: stop.kind.picture.sticker), side: side * 0.68,
      isWritten: stop.state == .ready
    )
    .frame(width: side, height: side)
    .background(Color.muted.opacity(0.7), in: .rect(cornerRadius: side / 4, style: .continuous))
    .overlay(alignment: .bottomTrailing) {
      Group {
        if stop.state == .making {
          // Its circle keeps its size.
          ProgressView().controlSize(.mini).dynamicTypeSize(.large)
        } else {
          Image(systemName: stop.kind.symbol)
            .resizable().scaledToFit()
            .fontWeight(.medium)
            .foregroundStyle(Color(.foreground))
            .frame(width: mark * 0.54, height: mark * 0.54)
        }
      }
      .frame(width: mark, height: mark)
      .background(Color(.background), in: .circle)
      .overlay { Circle().strokeBorder(Color(.border), lineWidth: 1) }
      .offset(x: 6, y: 6)
    }
    .overlay(alignment: .topLeading) {
      if stop.isDone {
        Image(systemName: "checkmark")
          .resizable().scaledToFit()
          .fontWeight(.heavy)
          .frame(width: check * 0.48, height: check * 0.48)
          .foregroundStyle(Color(.background))
          .frame(width: check, height: check)
          .background(.success, in: .circle)
          .offset(x: -6, y: -6)
      }
    }
    .accessibilityHidden(true)
  }
}

/// A path's activities in the order they're done. It wraps, so a long one is never cut.
struct StopChain: View {
  let stops: [ShownStop]
  /// Where what they did in each is. Nil is only a picture.
  var open: ((ShownStop) -> Void)?

  var body: some View {
    FlowLayout(spacing: 8, rowSpacing: 16) {
      ForEach(Array(stops.enumerated()), id: \.element.id) { index, stop in
        HStack(spacing: 8) {
          if index > 0 {
            Image(systemName: "chevron.forward")
              .typeStyle(.meta.weight(.semibold))
              .dynamicTypeSize(.large)
              .foregroundStyle(.mutedForeground)
              .accessibilityHidden(true)
              .padding(.leading, 6)
          }
          if let open {
            Button {
              open(stop)
            } label: {
              StopPicture(stop: stop).contentShape(.rect)
            }
            .buttonStyle(.press)
            .accessibilityLabel(Text(verbatim: stop.words))
            .accessibilityAddTraits(.isLink)
          } else {
            StopPicture(stop: stop)
          }
        }
      }
    }
    .padding(.leading, 2)
    .padding(.trailing, 8)
    .padding(.bottom, 6)
  }
}
