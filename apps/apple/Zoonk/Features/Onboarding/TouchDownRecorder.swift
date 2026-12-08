import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// Hears every touch that begins in its window without taking it, since a button's action can't
/// say what pressed it: a press with no touch just before came from a keyboard or an assistive
/// input. A SwiftUI gesture beside a bar's buttons never hears their touches.
struct TouchDownRecorder: UIViewRepresentable {
  let touched: () -> Void

  func makeUIView(context: Context) -> RecorderView {
    RecorderView()
  }

  func updateUIView(_ view: RecorderView, context: Context) {
    view.touched = touched
  }

  final class RecorderView: UIView {
    var touched: () -> Void = {}

    private lazy var recognizer = TouchDownRecognizer { [weak self] in self?.touched() }

    override func didMoveToWindow() {
      super.didMoveToWindow()
      recognizer.view?.removeGestureRecognizer(recognizer)
      window?.addGestureRecognizer(recognizer)
    }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
      nil
    }
  }
}

private final class TouchDownRecognizer: UIGestureRecognizer, UIGestureRecognizerDelegate {
  private let onTouch: () -> Void

  init(onTouch: @escaping () -> Void) {
    self.onTouch = onTouch
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    onTouch()
    state = .failed
  }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
  ) -> Bool {
    true
  }
}
