import SwiftUI

/// A result's "Rewrite". A guest past the free grading is offered an account in its place, under a
/// note that says why (`BarNote.rewriteNeedsAccount`).
struct RewriteButton: View {
  let isBusy: Bool
  let needsAccount: Bool
  let action: () -> Void

  var body: some View {
    if needsAccount {
      LimitWayOn(limit: .signUpRequired)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    } else {
      BusyButton(isBusy: isBusy) {
        action()
      } label: {
        Text("Rewrite", tableName: "Essay", comment: "Rewrites the answer")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }
}

extension BarNote {
  static var rewriteNeedsAccount: BarNote {
    BarNote(HelpLimit.signUpRequired.sentence(), tone: .status)
  }
}
