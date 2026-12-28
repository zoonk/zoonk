import SwiftUI
import UIKit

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
        .typeStyle(.pageTitle.weight(.regular).symbol())
      Text(label)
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
    .padding()
    .accessibilityHidden(true)
    .background(isActive ? Color.boxBackground : .clear, in: shape)
    .overlay {
      shape.strokeBorder(isActive ? Color.vizAccent : Color(.border), lineWidth: isActive ? 2 : 1)
    }
    .opacity(isActive ? 1 : 0.5)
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

  private var shape: RoundedRectangle {
    RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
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
        TouchDownRecognizer { [weak self] touches in
          guard let self, isActive else { return }
          for touch in touches { onTap?(touch.timestamp) }
          onPressChange?(true)
        } onUp: { [weak self] in
          self?.onPressChange?(false)
        })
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

/// Every finger as it lands. A scroll view holds a view's own touches back until it knows it won't
/// scroll, and a tap quicker than that never arrives; a recognizer gets them at once.
private final class TouchDownRecognizer: UIGestureRecognizer {
  private let onDown: (Set<UITouch>) -> Void
  private let onUp: () -> Void

  init(onDown: @escaping (Set<UITouch>) -> Void, onUp: @escaping () -> Void) {
    self.onDown = onDown
    self.onUp = onUp
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    onDown(touches)
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    endIfLifted(event)
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    endIfLifted(event)
  }

  override func reset() {
    super.reset()
    onUp()
  }

  private func endIfLifted(_ event: UIEvent) {
    let isDown = event.touches(for: self)?.contains {
      $0.phase != .ended && $0.phase != .cancelled
    }
    if isDown != true { state = .failed }
  }
}
