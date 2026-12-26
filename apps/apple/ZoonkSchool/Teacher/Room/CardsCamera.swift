import SwiftUI

/// The phone's camera over a class holding up its cards. `holders` are by the number on their card, and
/// one that isn't in it isn't drawn or counted. `onRead` gets each card that held still, by its
/// student, as the choice on its upper side. An outline turns blue once its card is in `read`, whatever
/// it says. A new `round` forgets every card, so an arm still up from the last question is read again.
struct CardsCamera: View {
  /// Somebody whose card may be in the room.
  struct Holder {
    /// Their enrollment.
    let id: String
    let name: String
  }

  let holders: [Int: Holder]
  let read: Set<String>
  let round: String
  let onRead: ([String: Int]) -> Void

  @State private var tracked: (round: String, cards: [TrackedCard]) = ("", [])
  @State private var seen: (cards: [SeenCard], size: CGSize)?

  var body: some View {
    PaperCamera(
      label: Text(
        "The class, through this device’s camera", tableName: "Teacher",
        comment:
          "Names the camera's picture for VoiceOver, while it reads the cards a class holds up."
      ),
      off: Text("The camera is off here. Turn it on to read the cards.", tableName: "Teacher"),
      read: readCards, seen: follow
    ) {
      if let seen {
        Canvas { context, size in
          let onView = OnView(size, picture: seen.size)

          for card in seen.cards {
            if let holder = holders[card.number] {
              outline(card, holder, onView, &context)
            }
          }
        }
      }
    }
  }

  private func follow(_ cards: [SeenCard], in size: CGSize) {
    seen = (cards, size)
    tracked = (
      round,
      trackCards(
        tracked.round == round ? tracked.cards : [], cards,
        at: ProcessInfo.processInfo.systemUptime)
    )
    let steady = tracked.cards.compactMap { card in
      card.answer.flatMap { answer in holders[card.number].map { ($0.id, answer.rawValue) } }
    }
    if !steady.isEmpty { onRead(Dictionary(steady) { $1 }) }
  }

  /// A card's outline and whose it is. From the back row a name would cover the cards beside it, so only
  /// the outline shows.
  private func outline(
    _ card: SeenCard, _ holder: Holder, _ onView: OnView, _ context: inout GraphicsContext
  ) {
    let color = read.contains(holder.id) ? Color.success : .white
    context.stroke(
      onView.path(around: card.corners), with: .color(color),
      style: StrokeStyle(lineWidth: 5, lineJoin: .round))
    let corners = card.corners.map(onView.point)
    let (left, right) = (corners.map(\.x).min() ?? 0, corners.map(\.x).max() ?? 0)
    guard right - left >= 36 else { return }
    // Under the card's own edge: the mark is what's read of it, and white paper goes on around it.
    let (top, lowest) = (corners.map(\.y).min() ?? 0, corners.map(\.y).max() ?? 0)
    let bottom = (top + lowest) / 2 + (lowest - top) / 2 / cardMarkShare
    var words = context
    words.addFilter(.shadow(color: .black, radius: 4))
    words.draw(
      Text(verbatim: holder.name).font(.system(size: 15, weight: .medium)).foregroundStyle(.white),
      at: CGPoint(x: (left + right) / 2, y: bottom + 4), anchor: .top)
  }
}
