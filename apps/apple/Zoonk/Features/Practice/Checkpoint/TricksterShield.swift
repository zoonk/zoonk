import SwiftUI

/// What the answer just checked did to the fight: its one beat plays where it landed.
enum DuelBeat: Equatable {
  case block
  case hit
}

enum DuelMeterSize {
  case band
  case header

  fileprivate var plateHeight: CGFloat { self == .band ? 20 : 8 }
  fileprivate var plateGap: CGFloat { self == .band ? 4 : 3 }
  fileprivate var corner: CGFloat { self == .band ? 4 : 2 }
  fileprivate var ring: CGFloat { self == .band ? 20 : 8 }
  fileprivate var ringLine: CGFloat { self == .band ? 2 : 1.5 }
}

/// His shield as plates: one fills for each right answer, and a hit slams the newest one in.
struct TricksterShieldPlates: View {
  let broken: Int
  let segments: Int
  var size = DuelMeterSize.header
  var beat: DuelBeat?

  var body: some View {
    let cracked = min(broken, segments)

    HStack(spacing: size.plateGap) {
      ForEach(0..<max(segments, 0), id: \.self) { index in
        RoundedRectangle(cornerRadius: size.corner, style: .continuous)
          .strokeBorder(Color.mutedForeground.opacity(0.5), lineWidth: 1)
          .overlay {
            if index < cracked {
              RoundedRectangle(cornerRadius: size.corner, style: .continuous)
                .fill(.success)
                .settles(from: 2.4)
                .environment(\.celebrates, beat == .hit && index == cracked - 1)
            }
          }
      }
    }
    .frame(height: size.plateHeight)
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "The Trickster's shield", tableName: "Practice",
        comment: "Name of the meter of plates in a quiz duel: one breaks for each right answer")
    )
    .accessibilityValue(
      Text(
        "\(cracked) of \(segments) broken", tableName: "Practice",
        comment: "Spoken value of the Trickster's shield: plates broken of all plates"))
  }
}

/// The misses that lose the fight, as rings: one fills for each miss, a block lands the newest,
/// and the fight is his when the last one fills.
struct TricksterShieldRings: View {
  let misses: Int
  let chances: Int
  var size = DuelMeterSize.header
  var beat: DuelBeat?

  var body: some View {
    let spent = min(misses, chances)

    HStack(spacing: 4) {
      ForEach(0..<max(chances, 0), id: \.self) { index in
        Circle()
          .strokeBorder(Color(.foreground).opacity(0.2), lineWidth: size.ringLine)
          .overlay {
            if index < spent {
              Circle()
                .fill(.destructive)
                .settles(from: 0)
                .environment(\.celebrates, beat == .block && index == spent - 1)
            }
          }
          .frame(width: size.ring, height: size.ring)
      }
    }
    .fixedSize()
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "Misses", tableName: "Practice",
        comment:
          "Name of a small meter in a quiz duel against the Trickster: the wrong answers given, out of the number that loses the duel."
      )
    )
    .accessibilityValue(
      Text(
        "\(spent) of \(chances) misses", tableName: "Practice",
        comment:
          "Spoken value of the misses meter in a quiz duel: misses given of the misses that lose"
      ))
  }
}

/// A fight's header: his face, his shield as plates and the misses the learner can afford as
/// rings, where a run's question segments would be.
struct TricksterShieldBar: View {
  let state: CheckpointDuelState

  @ScaledMetric(relativeTo: .body) private var face = 28.0

  var body: some View {
    let beat = state.feedback.map { $0.isCorrect ? DuelBeat.hit : .block }

    HStack(spacing: 12) {
      // Grows with the text, up to main's 44 at the largest, so the plates keep their room.
      TricksterCharacter(faceOnly: true)
        .frame(width: min(face, 44), height: min(face, 44))

      TricksterShieldPlates(broken: state.broken, segments: state.plates, beat: beat)
      TricksterShieldRings(misses: state.misses, chances: state.chances, beat: beat)

    }
    .padding(.bottom, 4)
    .accessibilityElement(children: .contain)
  }
}
