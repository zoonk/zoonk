import SwiftUI

/// Somebody's classes as circles on a line, today's first and the others after a gap. One circle says
/// nothing the cover doesn't, so with fewer than two there's no road.
struct DayRoad: View {
  struct Stop: Identifiable {
    let id: String
    let name: String
    var state = ClassCircle.State.plain
    /// Under it: its hour, "now" or a day.
    var when: String?
    /// On another day, so it stands after a gap.
    var isLater = false
    /// In place of the name, for one of the subjects of somebody's only class.
    var picture: Art?
    var crest: SchoolCrest?
    let open: () -> Void
  }

  let stops: [Stop]

  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.listRowGutter) private var gutter
  @State private var position = ScrollPosition(idType: String.self)
  @State private var width: CGFloat = 0

  private var circle: CGFloat { sizeClass == .regular ? 64 : 52 }
  /// What a ring and a badge draw past their circle, which the scroll would cut.
  private let spill: CGFloat = 8

  var body: some View {
    if stops.count > 1 {
      ScrollView(.horizontal) {
        HStack(alignment: .top, spacing: 0) {
          ForEach(Array(stops.enumerated()), id: \.element.id) { index, stop in
            let next = stops.indices.contains(index + 1) ? stops[index + 1] : nil
            let isGap = next?.isLater == true && !stop.isLater

            mark(stop)
              .frame(
                width: next == nil ? circle : isGap ? circle + 32 : step, alignment: .leading
              )
              .background(alignment: .topLeading) {
                if next != nil, !isGap {
                  Rectangle()
                    .fill(stop.state == .done ? Color.success : .surface3)
                    .frame(width: step - circle, height: 2)
                    .offset(x: circle, y: circle / 2 - 1)
                }
              }
              .id(stop.id)
          }
        }
        .scrollTargetLayout()
        .padding(.horizontal, gutter)
        .padding(.vertical, spill)
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
      .scrollPosition($position, anchor: .leading)
      .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
      .padding(.horizontal, -gutter)
      .padding(.vertical, -spill)
      .onChange(of: stops.first { $0.state == .now }?.id, initial: true) { _, now in
        // The road opens on the class that's on, with the one before it in sight.
        if let index = stops.firstIndex(where: { $0.id == now }), index > 1 {
          position.scrollTo(id: stops[index - 1].id, anchor: .leading)
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(
        Text("Your classes", tableName: "Look", comment: "A teacher's classes of today, in order."))
    }
  }

  /// From one circle's edge to the next one's: they spread over the row, and never touch.
  private var step: CGFloat {
    let between = CGFloat(stops.count - 1)
    return min(148, max(circle + 16, (width - 2 * gutter - circle) / between))
  }

  private func mark(_ stop: Stop) -> some View {
    Button(action: stop.open) {
      VStack(spacing: 10) {
        ClassCircle(
          name: stop.name, state: stop.state, picture: stop.picture, crest: stop.crest, size: circle
        )
        if let when = stop.when {
          Text(verbatim: when)
            .typeStyle(stop.state == .now ? .data.weight(.medium) : .data)
            .dynamicTypeSize(...DynamicTypeSize.xLarge)
            .foregroundStyle(stop.state == .now ? .successText : .mutedForeground)
            .lineLimit(1)
            .fixedSize()
        }
      }
      .frame(width: circle)
      .contentShape(.rect)
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .combine)
  }
}

extension ButtonStyle where Self == PressStyle {
  /// A picture, a circle or a card that opens something: it dims as it's pressed.
  static var press: PressStyle { PressStyle() }
}

struct PressStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.6 : 1)
  }
}
