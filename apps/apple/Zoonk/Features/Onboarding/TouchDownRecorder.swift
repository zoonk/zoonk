import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// Hears every touch that begins in its window without taking it, since a button's action can't
/// say what pressed it: a press with no touch just before came from a keyboard or an assistive
/// input. A SwiftUI gesture beside a bar's buttons never hears their touches.
struct TouchDownRecorder: UIViewRepresentable {
  /// When the touch began, which a busy phone can deliver much later.
  let touched: (ContinuousClock.Instant) -> Void

  func makeUIView(context: Context) -> RecorderView {
    RecorderView()
  }

  func updateUIView(_ view: RecorderView, context: Context) {
    view.touched = touched
  }

  final class RecorderView: UIView {
    var touched: (ContinuousClock.Instant) -> Void = { _ in }

    private lazy var recognizer = TouchDownRecognizer { [weak self] beganAt in
      self?.touched(beganAt)
    }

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
  private let onTouch: (ContinuousClock.Instant) -> Void

  init(onTouch: @escaping (ContinuousClock.Instant) -> Void) {
    self.onTouch = onTouch
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    if let touch = touches.first {
      onTouch(.now - .seconds(ProcessInfo.processInfo.systemUptime - touch.timestamp))
    }

    state = .failed
  }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
  ) -> Bool {
    true
  }
}
