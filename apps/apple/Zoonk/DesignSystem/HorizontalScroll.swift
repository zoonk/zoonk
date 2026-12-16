import SwiftUI

func horizontalScrollFade(for width: CGFloat) -> CGFloat { min(64, width / 4) }

/// Main's `HorizontalScroll`: what can be wider than its room, such as a table or a program, scrolls
/// sideways, and a cut edge fades out, so the learner sees there's more. Content narrower than the
/// room fills it. The leading fade begins `leadingInset` in, past a column that stays put while the
/// rest scrolls under it, such as a program's line numbers.
struct HorizontalScroll<Content: View>: View {
  var keyboardScroll = false
  var leadingInset: CGFloat = 0
  var alignment: Alignment = .leading
  @ViewBuilder let content: Content

  @State private var visibleWidth: CGFloat = 0
  @State private var position = ScrollPosition()
  @State private var viewport = Viewport()
  @FocusState private var focused: Bool

  private struct Viewport: Equatable {
    var offset: CGFloat = 0
    var end: CGFloat = 0

    var leading: Bool { offset > 1 }
    var trailing: Bool { offset < end - 1 }
  }

  var body: some View {
    ScrollView(.horizontal) {
      content
        .frame(minWidth: visibleWidth, alignment: alignment)
    }
    .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
    .scrollPosition($position)
    .onScrollGeometryChange(for: CGFloat.self) {
      $0.containerSize.width
    } action: {
      visibleWidth = $1
    }
    .onScrollGeometryChange(for: Viewport.self) { geometry in
      Viewport(
        offset: geometry.contentOffset.x + geometry.contentInsets.leading,
        end: max(0, geometry.contentSize.width - geometry.containerSize.width))
    } action: {
      viewport = $1
    }
    .mask {
      HStack(spacing: 0) {
        Rectangle()
          .frame(width: viewport.leading ? leadingInset : 0)
        LinearGradient(colors: [.clear, .black], startPoint: .leading, endPoint: .trailing)
          .frame(width: viewport.leading ? horizontalScrollFade(for: visibleWidth) : 0)
        Rectangle()
        LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
          .frame(width: viewport.trailing ? horizontalScrollFade(for: visibleWidth) : 0)
      }
    }
    .focusable(keyboardScroll && viewport.end > 1)
    .focused($focused)
    .overlay {
      if keyboardScroll, focused {
        RoundedRectangle(cornerRadius: Radius.lg)
          .strokeBorder(Color(.foreground).opacity(0.5), lineWidth: 3)
          .allowsHitTesting(false)
      }
    }
    .onKeyPress(keys: [.leftArrow, .rightArrow, .home, .end]) { press in
      guard keyboardScroll, focused, viewport.end > 1,
        press.modifiers.intersection([.command, .control, .option, .shift]).isEmpty
      else { return .ignored }

      let x: CGFloat
      switch press.key {
      case .home: x = 0
      case .end: x = viewport.end
      case .leftArrow: x = viewport.offset - 40
      case .rightArrow: x = viewport.offset + 40
      default: return .ignored
      }
      position.scrollTo(x: min(viewport.end, max(0, x)))
      return .handled
    }
  }
}
