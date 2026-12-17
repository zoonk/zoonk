import SwiftUI

/// Main's `PathStageBar`: a stage of the plan as one part per lesson, ending in what ends it. Done
/// parts are filled, the next one is a ring that fills as far as it's answered (`share`), and later
/// ones sit on the track. On a story screen the parts after `before` were just done: they keep a
/// halo and fill in once, on the press that opened the screen. Hidden from VoiceOver, since the
/// words beside it say it as one sentence (`PathStage.spoken`).
struct PathStageBar: View {
  enum Size {
    /// Today's and the Plan's: 10pt parts and a 20pt end mark.
    case page
    /// A story screen's object: 16pt parts and a 40pt end mark.
    case story

    var height: CGFloat { self == .page ? 10 : 16 }
    var radius: CGFloat { self == .page ? 3 : 6 }
    var mark: CGFloat { self == .page ? 20 : 40 }
  }

  @Environment(\.colorSchemeContrast) private var contrast

  let stage: PathStage
  var share = 0.0
  var size = Size.page
  /// Lessons done before the one a story tells.
  var before: Int?

  var body: some View {
    HStack(spacing: 12) {
      HStack(spacing: 4) {
        ForEach(0..<stage.lessonsTotal, id: \.self) { index in
          part(index)
        }
      }
      .frame(height: size.height)

      if let end = stage.end {
        PathStageEndMark(end: end, size: size.mark)
      }
    }
    .accessibilityHidden(true)
  }

  @ViewBuilder
  private func part(_ index: Int) -> some View {
    let shape = RoundedRectangle(cornerRadius: size.radius, style: .continuous)
    let track = Color.studyTrack(contrast)

    if index < stage.lessonsDone {
      if let before, index >= before {
        PathStagePartFill(radius: size.radius, track: track)
          .background {
            shape.fill(Color.success.opacity(0.25)).padding(-4)
          }
      } else {
        shape.fill(.success)
      }
    } else if index == stage.lessonsDone {
      shape
        .fill(.clear)
        .overlay(alignment: .leading) {
          if share > 0 {
            GeometryReader { proxy in
              Rectangle()
                .fill(.success)
                .frame(width: proxy.size.width * min(share, 1))
            }
          }
        }
        .clipShape(shape)
        .overlay { shape.strokeBorder(.success, lineWidth: 1.5) }
    } else {
      shape.fill(track)
    }
  }
}

/// A part a story's lesson just did: it fills over the track once, on the press that opened it.
private struct PathStagePartFill: View {
  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var filled = false

  let radius: CGFloat
  let track: Color

  private var fills: Bool { celebrates && !reduceMotion }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)

    shape
      .fill(track)
      .overlay {
        Rectangle()
          .fill(.success)
          .scaleEffect(x: fills && !filled ? 0.001 : 1, anchor: .leading)
      }
      .clipShape(shape)
      .task {
        guard fills, !filled else { return }

        withAnimation(.easeOut(duration: .fill).delay(.beat)) {
          filled = true
        }
      }
  }
}

/// What ends a stage, as it stands: a check once it's over, else the Trickster's face, the call's
/// mark or the practice's.
struct PathStageEndMark: View {
  let end: PathStageEnd
  let size: CGFloat

  var body: some View {
    Group {
      if end.state == .done {
        Image(systemName: "checkmark")
          .font(.system(size: size * 0.8, weight: .bold))
          .foregroundStyle(.success)
      } else {
        switch end.kind {
        case .trickster:
          TricksterCharacter(faceOnly: true)
        case .call:
          kindIcon(.conversation)
        case .practice:
          kindIcon(.practice)
        }
      }
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }

  private func kindIcon(_ kind: LearnKind) -> some View {
    Image(systemName: kind.systemImage)
      .font(.system(size: size * 0.8, weight: .regular))
      .foregroundStyle(kind.color)
  }
}

/// Main's `NumberTile`: a stage's number on a small tile, filled in ink where the learner is.
struct NumberTile: View {
  let number: Int
  var isCurrent = false
  /// A larger tile for a card that leads with the stage (36pt, the story's next stage).
  var isLarge = false

  var body: some View {
    let side: CGFloat = isLarge ? 36 : 24

    Text(number, format: .number)
      .typeStyle(isLarge ? TypeStyle.body.monospaced().weight(.semibold) : .data.weight(.semibold))
      .lineLimit(1)
      .fixedSize()
      .padding(.horizontal, 4)
      .frame(minWidth: side, minHeight: side)
      .foregroundStyle(isCurrent ? Color(.systemBackground) : .mutedForeground)
      .background(
        isCurrent ? Color(.foreground) : Color.muted,
        in: .rect(cornerRadius: isLarge ? 10 : 6, style: .continuous)
      )
      .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
      .accessibilityHidden(true)
  }
}
