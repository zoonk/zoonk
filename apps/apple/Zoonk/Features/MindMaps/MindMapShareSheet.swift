import SwiftUI
import UIKit

/// A private map's link: the map, who can see it, Copy link and Stop sharing. A public map never
/// opens it: Share sends its page at once. Stopping is the map screen's request, so the page says
/// it ended once the sheet closes.
struct MindMapShareSheet: View {
  struct Shown: Identifiable, Hashable {
    let code: String
    let title: String
    let thumbnail: URL?

    var id: String { code }
  }

  @Environment(\.dismiss) private var dismiss
  @State private var copied = false

  let shown: Shown
  let stopping: VisitRequest<Bool>
  let onStop: () -> Void

  var body: some View {
    let url = MindMapLinks.sharedMap(code: shown.code)

    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 16) {
          HStack(spacing: 12) {
            thumbnail

            Text(shown.title)
              .typeStyle(.body.weight(.medium))
              .frame(maxWidth: .infinity, alignment: .leading)
          }

          Text(
            "Anyone with the link can see this map. Your file stays private.",
            tableName: "MindMaps",
            comment: "In the sheet that shares a private map: who sees it and what stays private"
          )
          .foregroundStyle(.mutedForeground)

          Text(verbatim: url.absoluteString)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
            .lineLimit(1)
            .truncationMode(.middle)
            .textSelection(.enabled)
            .environment(\.layoutDirection, .leftToRight)

          if stopping.outcome == false {
            FailureLine(message: Self.stopFailed)
          }
        }
        .scenePadding()
      }
      .bottomBar {
        BusyButton(isBusy: stopping.isRunning, role: .destructive, action: onStop) {
          Text(
            "Stop sharing", tableName: "MindMaps",
            comment: "Stops a private map's link from opening")
        }
        .buttonStyle(.outline)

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
            Image(systemName: copied ? "checkmark" : "doc.on.doc")
          }
        }
        .buttonStyle(.mainAction)
      }
      .navigationTitle(
        Text(
          "Share this map", tableName: "MindMaps", comment: "Title of a private map's share sheet")
      )
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
    }
  }

  private var thumbnail: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    return Group {
      if let thumbnail = shown.thumbnail {
        MindMapPicture(url: thumbnail, maxPixelSize: 192)
      } else {
        Color.muted
      }
    }
    .frame(width: 64, height: 64)
    .clipShape(shape)
    .overlay(shape.strokeBorder(.border))
    .accessibilityHidden(true)
  }

  static var stopFailed: LocalizedStringResource {
    LocalizedStringResource(
      "We couldn't stop sharing. Try again.", table: "MindMaps",
      comment: "Stopping a map's link failed")
  }

  private static var copiedLine: LocalizedStringResource {
    LocalizedStringResource(
      "Copied", table: "MindMaps", comment: "A shared map's link was copied")
  }
}
