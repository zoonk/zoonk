import SwiftUI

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

  static var editsKeptForRewrite: BarNote {
    BarNote(
      LocalizedStringResource(
        "This grade is for the version you sent first. Your changes are kept for your rewrite.",
        table: "Essay"), tone: .status)
  }
}
