import SwiftUI

/// Main's `StopsLine`: a set as a line of stops. A done one is a blue check, a lesson found known a
/// pale-blue check, a skipped one an open ring, a finished goal its flag; the next one is large with its
/// kind's mark, and later ones are small outlines. `arrives` plays the one beat, once: the stop just
/// finished lands and the track fills to what follows it.
struct StopsLine: View {
  struct Stop: Hashable {
    enum Mark {
      case done
      case known
      case skipped
      case later
      /// The stop a finished line runs on to: a ring around its kind's mark, with a halo.
      case onto
      case flag

      var isOver: Bool { self != .later && self != .onto }
    }

    let mark: Mark
    let kind: LearnKind

    init(_ mark: Mark, kind: LearnKind = .lesson) {
      self.mark = mark
      self.kind = kind
    }
  }

  /// How the next stop stands: ready to start, still being written, failed to open, closed by a
  /// limit, or a stop of another day (`later`), drawn in neutral.
  enum NextState {
    case ready, waiting, failed, locked, later
  }

  enum Size {
    case regular
    /// The stops gone by are the screen's object, as a finished set's checks.
    case large
  }

  let stops: [Stop]
  /// The index of the stop the screen is about; nil when it's about the ones gone by.
  var next: Int?
  var state = NextState.ready
  var size = Size.regular
  /// The line fades on past its last stop: more comes after.
  var runsOn = false
  /// A finished line comes in from the column's edge and runs out to the other.
  var through = false
  /// Says the same to VoiceOver ("2 of 5 done").
  let label: Text
  var arrives = false

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.celebrates) private var celebrates
  @State private var filled = false

  /// With more stops than a phone's width holds as marks, the small ones are dots.
  private var isDense: Bool { stops.count > 7 }

  private var plays: Bool { arrives && celebrates && !reduceMotion }

  /// The stop the last one gone by leads to.
  private var arrival: Int? {
    next ?? stops.lastIndex { $0.mark.isOver }.map { $0 + 1 }
  }

  var body: some View {
    ViewThatFits(in: .horizontal) {
      if size == .large, !isDense {
        line(markSize: 48)
        line(markSize: 40)
      }

      line(markSize: 28)
    }
    // Room for the next stop's halo, which reaches past its mark.
    .padding(.horizontal, next == nil ? 0 : 8)
    .frame(maxWidth: .infinity, alignment: next == nil ? .center : .leading)
    .layoutBlock(.graphic)
    .task {
      guard plays, !filled else { return }

      withAnimation(.easeOut(duration: .fill).delay(.beat)) {
        filled = true
      }
    }
    .accessibilityElement()
    .accessibilityLabel(label)
    .accessibilityAddTraits(.isImage)
  }

  private func line(markSize: CGFloat) -> some View {
    HStack(spacing: 0) {
      if through {
        Rectangle()
          .fill(.success)
          .frame(minWidth: 12, maxWidth: .infinity)
          .frame(height: 2)
      }

      ForEach(Array(stops.enumerated()), id: \.offset) { index, stop in
        Color.clear
          .frame(minWidth: isDense ? 12 : markSize + 4, maxWidth: .infinity)
          .frame(height: next == nil ? markSize : 80)
          .overlay {
            GeometryReader { cell in
              let width = cell.size.width
              ZStack {
                if index > 0 {
                  track(to: index)
                    .frame(width: width)
                    .offset(x: -width / 2)
                }

                Group {
                  if index == next {
                    NextStopMark(kind: stop.kind, state: state, size: min(80, width))
                  } else if isDense {
                    dot(stop)
                  } else {
                    SmallStop(
                      stop: stop,
                      size: stop.mark.isOver ? markSize : stop.mark == .onto ? 44 : 28
                    )
                    .environment(\.celebrates, arrives && celebrates && index + 1 == arrival)
                  }
                }
                .background(.background, in: .circle)
              }
              .frame(width: width, height: cell.size.height)
            }
          }
          .zIndex(Double(stops.count - index))
      }

      if through {
        Rectangle()
          .fill(.surface3)
          .frame(minWidth: 12, maxWidth: .infinity)
          .frame(height: 2)
      }

      if runsOn {
        LinearGradient(
          colors: [.surface3, .surface3.opacity(0)], startPoint: .leading, endPoint: .trailing
        )
        .frame(minWidth: 16, maxWidth: 40)
        .frame(height: 2)
        // Clear of the next stop's halo.
        .padding(.leading, next == stops.count - 1 ? 8 : 0)
      }
    }
  }

  private func track(to index: Int) -> some View {
    let from = stops[index - 1]
    let leadsOn =
      from.mark == .flag || (index != next && [.later, .onto].contains(stops[index].mark))

    return Rectangle()
      .fill(.surface3)
      .overlay(alignment: .leading) {
        if from.mark.isOver {
          Rectangle()
            .fill(
              LinearGradient(
                colors: [.success, leadsOn ? .surface3 : .success], startPoint: .leading,
                endPoint: .trailing)
            )
            .scaleEffect(x: plays && index == arrival && !filled ? 0.001 : 1, anchor: .leading)
        }
      }
      .frame(minWidth: isDense ? 4 : 8, maxWidth: .infinity)
      .frame(height: 2)
  }

  private func dot(_ stop: Stop) -> some View {
    let isFilled = stop.mark == .done || stop.mark == .flag
    let isKnown = stop.mark == .known

    return Circle()
      .fill(isFilled ? Color.success : isKnown ? Color.success.opacity(0.4) : .clear)
      .overlay {
        if !isFilled && !isKnown {
          Circle().strokeBorder(Color.border)
        }
      }
      .frame(width: 10, height: 10)
  }
}

private struct SmallStop: View {
  let stop: StopsLine.Stop
  let size: CGFloat

  var body: some View {
    let glyph = ZStack {
      if let symbol {
        Image(systemName: symbol)
          .font(.system(size: size * 0.43, weight: isFilled ? .bold : .medium))
      }
    }
    .frame(width: size, height: size)

    if isFilled {
      glyph
        .foregroundStyle(Color(.systemBackground))
        .background(.success, in: .circle)
        .settles()
    } else if stop.mark == .known {
      glyph
        .foregroundStyle(Color.successText)
        .background(Color.success.opacity(0.15), in: .circle)
    } else if stop.mark == .onto {
      glyph
        .foregroundStyle(Color(.foreground))
        .background(.background, in: .circle)
        .overlay {
          Circle().strokeBorder(Color.success, lineWidth: 2)
        }
        .background {
          Circle().fill(Color.success.opacity(0.2)).padding(-4)
        }
    } else {
      glyph
        .foregroundStyle(.mutedForeground)
        .overlay {
          Circle().strokeBorder(Color.border, lineWidth: size > 28 ? 2 : 1)
        }
    }
  }

  private var isFilled: Bool { stop.mark == .done || stop.mark == .flag }

  private var symbol: String? {
    switch stop.mark {
    case .done, .known: "checkmark"
    case .skipped: nil
    case .flag: "flag.fill"
    case .later, .onto: stop.kind.systemImage
    }
  }
}

private struct NextStopMark: View {
  let kind: LearnKind
  let state: StopsLine.NextState
  let size: CGFloat

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    mark
      .font(.system(size: size * 0.375, weight: .medium))
      .foregroundStyle(ink)
      .frame(width: size, height: size)
      .background(fill, in: .circle)
      .overlay {
        Circle().strokeBorder(ring, lineWidth: 2)
      }
      .background {
        Circle().strokeBorder(halo, lineWidth: 8).padding(-8)
      }
  }

  @ViewBuilder
  private var mark: some View {
    switch state {
    case .ready, .later:
      Image(systemName: kind.systemImage)
    case .waiting:
      ProgressView()
        .controlSize(.large)
        .tint(ink)
    case .failed:
      Image(systemName: "exclamationmark.circle")
    case .locked:
      Image(systemName: "lock")
    }
  }

  private var isNeutral: Bool { state == .locked || state == .later }

  private var ink: Color {
    switch state {
    case .failed: .warningText
    case .locked, .later: Color(.foreground)
    case .ready, .waiting: .successText
    }
  }

  private var fill: Color {
    switch state {
    case .failed: Color.warning.opacity(0.12)
    case .locked, .later: Color.surface3.opacity(0.4)
    case .ready, .waiting: Color.success.opacity(0.1)
    }
  }

  private var ring: Color {
    switch state {
    case .failed: .warning
    case .locked, .later: .border
    case .ready, .waiting: .success
    }
  }

  private var halo: Color {
    switch state {
    case .failed: Color.warning.opacity(0.18)
    case .locked, .later: Color(.foreground).opacity(0.05)
    case .ready, .waiting: Color.success.opacity(0.15)
    }
  }
}
