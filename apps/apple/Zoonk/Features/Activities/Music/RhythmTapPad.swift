import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// The big pad the learner taps. A tap counts the moment the finger or key goes down (not on
/// release), timed by the touch's or key press's own timestamp, the host clock the clicks are
/// scheduled on. Space taps too, from a hardware keyboard. VoiceOver users tap it directly
/// (`allowsDirectInteraction`), since a double tap can't keep time.
struct RhythmTapPad: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.hasHardwareKeyboard) private var hasKeyboard
  @State private var isPressed = false

  let isActive: Bool
  let isCountingIn: Bool
  let onTap: (TimeInterval) -> Void

  var body: some View {
    VStack(spacing: 4) {
      Image(systemName: "hand.tap")
        .typeStyle(.pageTitle.weight(.regular))
      title
        .typeStyle(.body.weight(.semibold))

      if hasKeyboard {
        Text(
          "or press Space", tableName: "ActivitiesMusic"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, minHeight: 128)
    .padding(.horizontal)
    .accessibilityHidden(true)
    .activityBox()
    .scaleEffect(isPressed && !reduceMotion ? 0.98 : 1)
    .animation(.snappy(duration: 0.1), value: isPressed)
    .overlay {
      RhythmTapSurface(isActive: isActive, label: label) { time in
        onTap(time)
      } onPressChange: { pressed in
        isPressed = pressed
      }
    }
    .sensoryFeedback(.impact(weight: .light), trigger: isPressed) { _, pressed in
      pressed && isActive
    }
  }

  private var title: Text {
    isCountingIn
      ? Text(
        "Get ready…", tableName: "ActivitiesMusic")
      : Text("Tap here", tableName: "ActivitiesMusic")
  }

  private var label: String {
    isCountingIn
      ? String(
        localized: "Get ready…", table: "ActivitiesMusic")
      : String(localized: "Tap here", table: "ActivitiesMusic")
  }
}

/// A transparent UIKit view over the pad: SwiftUI's gestures don't carry the touch's time.
private struct RhythmTapSurface: UIViewRepresentable {
  let isActive: Bool
  let label: String
  let onTap: (TimeInterval) -> Void
  let onPressChange: (Bool) -> Void

  func makeUIView(context: Context) -> TapSurfaceView {
    TapSurfaceView()
  }

  func updateUIView(_ view: TapSurfaceView, context: Context) {
    view.isActive = isActive
    view.onTap = onTap
    view.onPressChange = onPressChange
    view.accessibilityLabel = label
    view.accessibilityTraits =
      isActive ? [.allowsDirectInteraction, .button] : [.button, .notEnabled]

    if isActive, view.window != nil, !view.isFirstResponder {
      view.becomeFirstResponder()
    } else if !isActive, view.isFirstResponder {
      view.resignFirstResponder()
    }
  }

  final class TapSurfaceView: UIView {
    var isActive = false
    var onTap: ((TimeInterval) -> Void)?
    var onPressChange: ((Bool) -> Void)?

    override init(frame: CGRect) {
      super.init(frame: frame)
      backgroundColor = .clear
      isMultipleTouchEnabled = true
      isAccessibilityElement = true
      addGestureRecognizer(
        TouchRecognizer(
          onDown: { [weak self] time in
            guard let self, self.isActive else { return }
            self.onTap?(time)
            self.onPressChange?(true)
          },
          onUp: { [weak self] in self?.onPressChange?(false) }))
    }

    required init?(coder: NSCoder) {
      nil
    }

    override var canBecomeFirstResponder: Bool { true }

    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
      let spaces = presses.filter { $0.key?.keyCode == .keyboardSpacebar }

      guard isActive, !spaces.isEmpty else {
        super.pressesBegan(presses, with: event)
        return
      }

      for press in spaces {
        onTap?(press.timestamp)
      }

      onPressChange?(true)
    }

    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
      onPressChange?(false)
      super.pressesEnded(presses, with: event)
    }

    /// VoiceOver's double tap, when direct interaction is off: it counts when it lands.
    override func accessibilityActivate() -> Bool {
      guard isActive else {
        return false
      }

      onTap?(ProcessInfo.processInfo.systemUptime)
      return true
    }
  }
}

/// Hears each finger the moment it lands. A view inside a scroll view gets a touch late, and never
/// gets a quick one that the screen's own tap gestures recognize first, so its tap wouldn't count.
private final class TouchRecognizer: UIGestureRecognizer {
  private let onDown: (TimeInterval) -> Void
  private let onUp: () -> Void

  init(onDown: @escaping (TimeInterval) -> Void, onUp: @escaping () -> Void) {
    self.onDown = onDown
    self.onUp = onUp
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesEnded = false
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    for touch in touches {
      onDown(touch.timestamp)
    }
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    end(event)
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    end(event)
  }

  override func reset() {
    super.reset()
    onUp()
  }

  override func canBePrevented(by preventingGestureRecognizer: UIGestureRecognizer) -> Bool {
    false
  }

  /// It never claims the touch: once every finger is up it gives way.
  private func end(_ event: UIEvent) {
    let isLast = event.touches(for: self)?.allSatisfy {
      $0.phase == .ended || $0.phase == .cancelled
    }
    if isLast ?? true { state = .failed }
  }
}
