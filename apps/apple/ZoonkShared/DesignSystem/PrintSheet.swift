import SwiftUI
import UIKit

@MainActor
enum PrintSheet {
  /// The system's print sheet, which also saves a PDF, pointing at `anchor` where it's a popover.
  /// `data` is a picture or a PDF, and prints scaled to fit any paper.
  static func print(
    _ data: Data, jobName: String, orientation: UIPrintInfo.Orientation = .portrait,
    from anchor: UIView?
  ) {
    let info = UIPrintInfo.printInfo()
    info.jobName = jobName
    info.orientation = orientation
    info.outputType = .general

    let controller = UIPrintInteractionController.shared
    controller.printInfo = info
    controller.printingItem = data

    if let anchor {
      controller.present(from: anchor.bounds, in: anchor, animated: true)
    } else {
      controller.present(animated: true)
    }
  }
}

/// The view the print popover points at.
@MainActor
final class PrintAnchor {
  weak var view: UIView?
}

struct PrintAnchorView: UIViewRepresentable {
  let anchor: PrintAnchor

  func makeUIView(context: Context) -> UIView {
    let view = UIView()
    view.isUserInteractionEnabled = false
    anchor.view = view
    return view
  }

  func updateUIView(_ view: UIView, context: Context) {
    anchor.view = view
  }
}
