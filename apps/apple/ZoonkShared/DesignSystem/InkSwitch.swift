import SwiftUI

/// The system switch, on in ink as main's is. In the dark that ink is near white, where the system's
/// white knob can't be seen and SwiftUI can't color it, so the knob takes the page's own dark.
struct InkSwitch: UIViewRepresentable {
  @Binding var isOn: Bool

  func makeCoordinator() -> Coordinator { Coordinator(self) }

  func makeUIView(context: Context) -> UISwitch {
    let view = UISwitch()
    view.isOn = isOn
    view.onTintColor = UIColor(resource: .foreground)
    view.addTarget(context.coordinator, action: #selector(Coordinator.changed), for: .valueChanged)
    return view
  }

  func updateUIView(_ view: UISwitch, context: Context) {
    context.coordinator.parent = self
    view.isEnabled = context.environment.isEnabled
    view.thumbTintColor =
      isOn && context.environment.colorScheme == .dark ? UIColor(resource: .background) : nil
    if view.isOn != isOn { view.setOn(isOn, animated: true) }
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: UISwitch, context: Context) -> CGSize? {
    uiView.intrinsicContentSize
  }

  @MainActor
  final class Coordinator: NSObject {
    var parent: InkSwitch

    init(_ parent: InkSwitch) { self.parent = parent }

    @objc func changed(_ view: UISwitch) {
      parent.isOn = view.isOn

      // A change its owner turned down leaves the value as it was, with nothing to draw again.
      Task {
        if view.isOn != parent.isOn { view.setOn(parent.isOn, animated: true) }
      }
    }
  }
}
