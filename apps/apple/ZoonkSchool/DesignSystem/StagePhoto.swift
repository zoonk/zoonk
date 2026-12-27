import SwiftUI

/// The page a child wrote on, while they learn to write.
struct StagePhoto: View {
  let name: String
  let workID: String

  var body: some View {
    PhotoTile(
      path: "work-files/\(workID)/\(name)",
      label: String(
        localized: "The page they wrote", table: "School",
        comment: "For VoiceOver: a photo of the page a child wrote on.")
    )
    .frame(maxWidth: 160)
  }
}
