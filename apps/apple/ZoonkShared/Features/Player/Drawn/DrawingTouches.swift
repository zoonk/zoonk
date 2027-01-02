import SwiftUI

/// Over the drawing, a control at each thing a finger moves: a button where a tap moves it, and a
/// slider through its stops where it's dragged. Each is at least 48 points, however small the thing.
struct DrawingTouches: View {
  private static let least: CGFloat = 48
  private static let space = "drawing"

  let stage: DrawingStage
  let player: DrawnPlayer
  let soundsEnabled: Bool

  var body: some View {
    GeometryReader { proxy in
      let scale = proxy.size.width / stage.book.size.width

      ForEach(player.moves) { move in
        let frame = player.spot(of: move)?.frame ?? .zero
        let room = move.kind == .drag ? 16.0 : 0

        control(move, scale: scale)
          .frame(
            width: max(Self.least, (frame.width + room) * scale),
            height: max(Self.least, (frame.height + room) * scale)
          )
          .position(x: frame.midX * scale, y: frame.midY * scale)
      }
    }
    .coordinateSpace(.named(Self.space))
    .sensoryFeedback(.selection, trigger: player.held.map { Int($0.at.rounded()) }) { old, new in
      old != nil && new != nil
    }
  }

  @ViewBuilder
  private func control(_ move: DrawingMove, scale: CGFloat) -> some View {
    switch move.kind {
    case .tap:
      Button {
        guard let to = move.to else { return }
        Sounds.shared.play(.click, silent: !soundsEnabled)
        player.move(to: to, soundsEnabled: soundsEnabled)
      } label: {
        Color.clear.contentShape(.rect(cornerRadius: Radius.xl))
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(verbatim: move.label))
    case .drag:
      DragControl(
        move: move, player: player, soundsEnabled: soundsEnabled, scale: scale,
        space: .named(Self.space))
    }
  }
}

private struct DragControl: View {
  @GestureState private var isDragging = false
  @FocusState private var isFocused: Bool

  let move: DrawingMove
  let player: DrawnPlayer
  let soundsEnabled: Bool
  let scale: CGFloat
  let space: NamedCoordinateSpace

  private var stop: Int {
    if let held = player.held, held.move.id == move.id { return Int(held.at.rounded()) }
    guard let track = player.book.track(of: move) else { return 0 }
    return Int(player.stop(of: move, on: track).rounded())
  }

  var body: some View {
    let stops = move.stops ?? []

    Color.clear
      .contentShape(.rect)
      .accessibilityElement()
      .accessibilityLabel(Text(verbatim: move.label))
      .accessibilityValue(
        Text(verbatim: stops.indices.contains(stop) ? stops[stop].label : "")
      )
      .accessibilityAdjustableAction { direction in
        switch direction {
        case .increment: step(1)
        case .decrement: step(-1)
        @unknown default: break
        }
      }
      .focusable(interactions: .edit)
      .focused($isFocused)
      .onKeyPress(keys: [.leftArrow, .rightArrow, .upArrow, .downArrow]) { press in
        step([.rightArrow, .upArrow].contains(press.key) ? 1 : -1)
        return .handled
      }
      // From the first touch, so neither the page's scroll nor the way back takes the finger.
      .gesture(
        DragGesture(minimumDistance: 0, coordinateSpace: space)
          .updating($isDragging) { _, isDragging, _ in isDragging = true }
          .onChanged { drag in
            player.hold(
              move,
              movedBy: CGSize(
                width: drag.translation.width / scale, height: drag.translation.height / scale))
          }
          .onEnded { _ in player.letGo(isSet: true, soundsEnabled: soundsEnabled) }
      )
      // A call or another gesture took the finger away.
      .onChange(of: isDragging) { _, isDragging in
        if !isDragging { player.letGo(isSet: false, soundsEnabled: soundsEnabled) }
      }
  }

  private func step(_ by: Int) {
    guard let stops = move.stops else { return }
    let next = min(stops.count - 1, max(0, stop + by))
    if next != stop { player.move(to: stops[next].to, soundsEnabled: soundsEnabled) }
  }
}
