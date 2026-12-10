import SwiftUI
import UIKit

/// A private map's link: its thumbnail, who can see it, Copy link and Stop sharing. A public map
/// never opens it: Share sends its page at once.
struct MindMapShareSheet: View {
  struct Shown: Identifiable, Hashable {
    let code: String
    let thumbnail: URL?

    var id: String { code }
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(OwnMindMapsStore.self) private var store
  @State private var copied = false
  @State private var stopping = VisitRequest<Bool>()

  let shown: Shown
  let mapId: String

  var body: some View {
    let url = MindMapLinks.sharedMap(code: shown.code)

    NavigationStack {
      ScrollView {
        VStack(spacing: 20) {
          thumbnail

          Text(
            "Anyone with the link can see this map. Your file stays private.",
            tableName: "MindMaps",
            comment: "In the sheet that shares a private map: who sees it and what stays private"
          )
          .multilineTextAlignment(.center)

          Text(verbatim: url.absoluteString)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
            .lineLimit(1)
            .truncationMode(.middle)
            .textSelection(.enabled)

          VStack(spacing: 12) {
            Button {
              UIPasteboard.general.string = url.absoluteString
              copied = true
              announcePolitely(String(localized: Self.copiedLine))
            } label: {
              Label {
                copied
                  ? Text(Self.copiedLine)
                  : Text("Copy link", tableName: "MindMaps", comment: "Copies a shared map's link")
              } icon: {
                Image(systemName: copied ? "checkmark" : "link")
              }
            }
            .buttonStyle(.mainAction)
            .frame(maxWidth: .infinity)

            BusyButton(isBusy: stopping.isRunning, role: .destructive) {
              stop()
            } label: {
              Text(
                "Stop sharing", tableName: "MindMaps",
                comment: "Stops a private map's link from opening")
            }
            .buttonStyle(.outline)
            .frame(maxWidth: .infinity)

            if stopping.outcome == false {
              FailureLine(
                message: LocalizedStringResource(
                  "We couldn't stop sharing it. Try again in a moment.", table: "MindMaps",
                  comment: "Stopping a map's link failed"))
            }
          }
          .controlSize(.large)
        }
        .scenePadding()
      }
      .navigationTitle(
        Text("Share map", tableName: "MindMaps", comment: "Title of a private map's share sheet")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
    .presentationDetents([.medium, .large])
    .onDisappear { stopping.leave() }
  }

  private var thumbnail: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    return AsyncImage(url: shown.thumbnail) { image in
      image.resizable().scaledToFill()
    } placeholder: {
      Color.muted
    }
    .frame(width: 120, height: 120)
    .clipShape(shape)
    .overlay(shape.strokeBorder(.border))
    .accessibilityHidden(true)
  }

  private static var copiedLine: LocalizedStringResource {
    LocalizedStringResource(
      "Link copied", table: "MindMaps", comment: "A shared map's link was copied")
  }

  private func stop() {
    stopping.run { [store, mapId] in
      await store.stopSharing(id: mapId)
    } then: { stopped in
      if stopped == true {
        dismiss()
      }
    }
  }
}
