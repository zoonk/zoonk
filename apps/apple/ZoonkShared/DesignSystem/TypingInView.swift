import SwiftUI

extension View {
  /// On what scrolls a page's or a sheet's content: what's being typed stays clear of the
  /// keyboard and of the bottom bar over it, also once a failure's words make that bar taller. The
  /// system clears only the keyboard, and not even that for a field that scrolls its own words.
  func keepsTypingInView() -> some View {
    modifier(KeepsTypingInView())
  }
}

private struct KeepsTypingInView: ViewModifier {
  func body(content: Content) -> some View {
    content
      .onScrollGeometryChange(for: CGFloat.self) {
        $0.contentInsets.bottom
      } action: { before, now in
        if now > before { show() }
      }
      .onReceive(
        NotificationCenter.default.publisher(for: UITextField.textDidBeginEditingNotification)
      ) { _ in show() }
      .onReceive(
        NotificationCenter.default.publisher(for: UITextView.textDidBeginEditingNotification)
      ) { _ in show() }
      // Its next line may be under the bar before the field grows.
      .onReceive(NotificationCenter.default.publisher(for: UITextView.textDidChangeNotification)) {
        _ in show()
      }
      .onReceive(
        NotificationCenter.default.publisher(for: UIResponder.keyboardDidShowNotification)
      ) { _ in show() }
  }

  /// After the layout that asked for it.
  private func show() {
    Task {
      guard let field = UIResponder.first as? UIView & UITextInput else { return }
      field.scrollIntoRoom()
    }
  }
}

extension UIResponder {
  private static weak var found: UIResponder?

  fileprivate static var first: UIResponder? {
    found = nil
    UIApplication.shared.sendAction(#selector(noteFirst), to: nil, from: nil, for: nil)
    return found
  }

  @objc private func noteFirst() { Self.found = self }
}

extension UITextInput where Self: UIView {
  /// The whole field where it fits. One taller than the page's room shows as much of itself as
  /// there's room for, with the caret's line in it.
  fileprivate func scrollIntoRoom() {
    var above = superview
    while let view = above, !(view is UIScrollView) { above = view.superview }
    guard let page = above as? UIScrollView, let end = selectedTextRange?.end else { return }

    // With the field's own border and a little air.
    let air = -16.0
    let room = page.bounds.inset(by: page.adjustedContentInset)
    let field = convert(bounds, to: page).insetBy(dx: 0, dy: air)
    let line = convert(caretRect(for: end), to: page).insetBy(dx: 0, dy: air)

    if field.height <= room.height {
      page.scrollRectToVisible(field, animated: true)
    } else if line.minY < room.minY || line.maxY > room.maxY {
      let bottom = max(line.maxY, field.minY + room.height)
      page.scrollRectToVisible(
        CGRect(x: field.minX, y: bottom - room.height, width: field.width, height: room.height),
        animated: true)
    }
  }
}
