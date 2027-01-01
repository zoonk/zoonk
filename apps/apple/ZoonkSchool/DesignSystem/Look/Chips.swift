import SwiftUI

/// How many of a class are here. It opens attendance again, since who's here changes all morning.
struct HereChip: View {
  struct Taken: Equatable {
    let here: Int
    let of: Int
  }

  /// Nil until somebody took attendance.
  let taken: Taken?
  let open: () -> Void

  var body: some View {
    PillButton(open: open) {
      HStack(spacing: 8) {
        if let taken {
          ShareRing(share: taken.of > 0 ? Double(taken.here) / Double(taken.of) : 0, size: 20)
          Text(
            "\(taken.here) of \(taken.of) here", tableName: "Look",
            comment:
              "[button] How many students are here, of how many in the class. Opens attendance.")
        } else {
          Text("Attendance", tableName: "Look")
        }
      }
    }
  }
}

/// A small round button with words, beside a title or on a cover.
struct PillButton<Label: View>: View {
  let open: () -> Void
  @ViewBuilder let label: Label

  @Environment(\.isCoverCard) private var isOnCard

  var body: some View {
    Button(action: open) {
      label
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))
        .lineLimit(1)
        .padding(.horizontal, 12)
        .frame(minHeight: 36)
        .background(isOnCard ? Color(.background) : .muted, in: .capsule)
        .padding(.vertical, 4)
        .contentShape(.rect)
    }
    .buttonStyle(.press)
    .fixedSize()
  }
}

/// How much of something, as large as a letter: a blue arc over its track.
struct ShareRing: View {
  let share: Double
  let size: CGFloat
  /// Of its size. One as large as a picture is thinner.
  var weight: CGFloat = 0.17

  var body: some View {
    let line = size * weight
    ZStack {
      Circle().stroke(.surface3, lineWidth: line)
      Circle().trim(from: 0, to: min(1, max(0, share)))
        .stroke(.success, style: StrokeStyle(lineWidth: line, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
    .padding(line / 2)
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}

/// "1 of 3 ›": goes to the next one and does nothing about this one.
struct Pager: View {
  /// From 1.
  let current: Int
  let of: Int
  let next: () -> Void

  var body: some View {
    if of > 1 {
      Button(action: next) {
        HStack(spacing: 4) {
          Text(
            "\(current) of \(of)", tableName: "Look",
            comment: "Which one of several is on the screen, such as 1 of 3.")
          Image(systemName: "chevron.forward").imageScale(.small)
        }
        .typeStyle(.rowTitle.monospacedDigit())
        .foregroundStyle(.mutedForeground)
        .frame(minHeight: minimumRowHeight)
        .contentShape(.rect)
      }
      .buttonStyle(.press)
      .fixedSize()
      .accessibilityHint(
        Text(
          "Shows the next one", tableName: "Look",
          comment: "VoiceOver: what pressing “1 of 3” does."))
    }
  }
}

/// The week before and the one after. Where there's none, its arrow rests.
struct WeekSteps: View {
  let before: (() -> Void)?
  let after: (() -> Void)?

  var body: some View {
    HStack(spacing: 8) {
      step("chevron.backward", Text("The week before", tableName: "Look"), before)
      step("chevron.forward", Text("The week after", tableName: "Look"), after)
    }
    .fixedSize()
  }

  private func step(_ symbol: String, _ label: Text, _ go: (() -> Void)?) -> some View {
    Button {
      go?()
    } label: {
      Label {
        label
      } icon: {
        Image(systemName: symbol)
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
    .disabled(go == nil)
  }
}
