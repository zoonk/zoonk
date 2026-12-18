import SwiftUI
import UIKit

/// A chapter's map full screen, on the goal that opened it whatever goal is shown meanwhile.
struct MindMapScreen: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(MindMapsStore.self) private var store
  @State private var showsOutline = false

  let goalId: String
  let chapterId: String

  var body: some View {
    let map = store.map(goalId: goalId, chapterId: chapterId)

    NavigationStack {
      content(map)
        .navigationTitle(
          map.value.map { Text($0.title) }
            ?? Text(
              "Mind map", tableName: "MindMaps")
        )
        .loads(map, refreshable: false)
        .toolbarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) {
            Button(role: .close) {
              dismiss()
            } label: {
              Label {
                Text("Close", tableName: "MindMaps")
              } icon: {
                Image(systemName: "xmark")
              }
            }
          }
        }
        .mindMapSaveVisit()
    }
  }

  @ViewBuilder
  private func content(_ map: Resource<ChapterMindMap>) -> some View {
    switch map.state {
    case .loaded(let value):
      let picture = value.image?.picture

      Group {
        if let picture, !showsOutline {
          ZoomableRemoteImage(picture: picture, title: value.title)
        } else if let outline = value.outline {
          ScrollView {
            MindMapOutlineView(outline: outline)
              .taskColumn(alignment: .leading)
          }
        } else {
          StateMessage {
            Label {
              Text(
                "The mind map couldn’t be made this time.", tableName: "MindMaps",
                comment: "Shown when a chapter has no map to show")
            } icon: {
              Image(systemName: LearnKind.mindMap.systemImage)
            }
          }
          .lonePage()
        }
      }
      .toolbar {
        if value.status == .ready {
          ToolbarItem(placement: .primaryAction) {
            MindMapSaveButton(
              target: SaveTarget(
                key: MindMapKey(kind: .chapter, targetId: value.chapterId), title: value.title,
                chapterId: value.chapterId), goalId: goalId, server: value.saved)
          }
        }

        if picture != nil, value.outline != nil {
          ToolbarItem(placement: .primaryAction) {
            Toggle(isOn: $showsOutline) {
              Label {
                Text(
                  "As text", tableName: "MindMaps")
              } icon: {
                Image(systemName: "text.alignleft")
              }
            }
            .toggleStyle(.button)
          }
        }
      }
    case .failed, .empty:
      MindMapUnreachable {
        Task { await map.refresh() }
      }
    case .idle, .loading:
      PageLoading()
    }
  }
}

/// A read of maps that didn't reach the server, as main says it, with an outlined Try again so a
/// screen's own main button stays the only filled one.
struct MindMapUnreachable: View {
  let retry: () -> Void

  var body: some View {
    PageLoadFailure(inBar: false) {
      Label {
        Text(
          "We couldn’t reach the server.", tableName: "MindMaps",
          comment: "A map that failed to load")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } description: {
      Text(
        "Check your connection.", tableName: "MindMaps",
        comment: "Under a map that failed to load: what the learner can check")
    } retry: {
      retry()
    }
  }
}

/// Main's `MindMapOutline`: the map in words, a section per branch: its number and title, its line
/// and its points, then the comparison as a table and the gist last. `isTitled` leads with the
/// map's own title where nothing above names it.
struct MindMapOutlineView: View {
  @Environment(\.legibilityWeight) private var legibility

  let outline: ChapterMindMap.Outline
  var isTitled = false

  var body: some View {
    VStack(alignment: .leading, spacing: 32) {
      VStack(alignment: .leading, spacing: 4) {
        if isTitled {
          Text(outline.title)
            .typeStyle(.stepHeading)
            .accessibilityAddTraits(.isHeader)
        }

        Text(outline.centralIdea)
      }

      ForEach(Array(outline.branches.enumerated()), id: \.offset) { index, branch in
        VStack(alignment: .leading, spacing: 8) {
          HStack(alignment: .firstTextBaseline, spacing: outlineLeadGap) {
            Text(verbatim: (index + 1).formatted(.number.locale(.appLanguage)))
              .typeStyle(outlineNumber)
              .foregroundStyle(.mutedForeground)
              .accessibilityHidden(true)
            Text(branch.title)
              .typeStyle(.reading.weight(.semibold))
          }
          .accessibilityElement(children: .combine)
          .accessibilityAddTraits(.isHeader)

          Text(branch.explanation)
          OutlinePoints(points: branch.points)
        }
      }

      if let comparison = outline.comparison {
        ComparisonTable(comparison: comparison)
      }

      VStack(alignment: .leading, spacing: 24) {
        Divider()

        Text(
          AttributedString(
            localized: "**In short:** \(outline.summary)", table: "MindMaps",
            comment: "The map's summary, after its label in bold"),
          strong: .semibold, legibility: legibility)
      }
    }
    .typeStyle(.shortReading)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// The things a map sets side by side, a column each, their points row by row.
private struct ComparisonTable: View {
  let comparison: ChapterMindMap.Outline.Comparison

  var body: some View {
    let rows = comparison.columns.map(\.points.count).max() ?? 0

    VStack(alignment: .leading, spacing: 12) {
      Text(comparison.title)
        .typeStyle(.reading.weight(.semibold))
        .accessibilityAddTraits(.isHeader)

      Grid(alignment: .topLeading, horizontalSpacing: 16, verticalSpacing: 10) {
        GridRow {
          ForEach(comparison.columns, id: \.self) { column in
            Text(column.name)
              .typeStyle(.note.weight(.medium))
              .foregroundStyle(.mutedForeground)
              .frame(maxWidth: .infinity, alignment: .leading)
          }
        }

        ForEach(0..<rows, id: \.self) { row in
          RowDivider()

          GridRow {
            ForEach(comparison.columns, id: \.self) { column in
              Text(row < column.points.count ? column.points[row] : "")
                .typeStyle(.body)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
          }
        }
      }
    }
  }
}

private let outlineNumber = TypeStyle.data.weight(.medium)
private let outlineLeadGap: CGFloat = 10

/// A branch's bullets, muted under its words, which start on its title's edge: each bullet takes
/// the width of the branch's number.
private struct OutlinePoints: View {
  @State private var digit: CGFloat = 0

  let points: [String]

  var body: some View {
    ForEach(points, id: \.self) { point in
      HStack(alignment: .firstTextBaseline, spacing: outlineLeadGap) {
        Text(verbatim: "•")
          .frame(minWidth: digit, alignment: .leading)
          .background(alignment: .leading) {
            Text(verbatim: "0")
              .typeStyle(outlineNumber)
              .fixedSize()
              .hidden()
              .onGeometryChange(for: CGFloat.self, of: \.size.width) { digit = $0 }
          }
          .accessibilityHidden(true)
        Text(point)
      }
      .foregroundStyle(.mutedForeground)
    }
  }
}

struct ZoomableRemoteImage: View {
  var load = MindMapPictureLoad()

  let picture: MindMapContent.Picture
  let title: String

  var body: some View {
    let original = load.original(picture.url)
    Group {
      if let image = original ?? load.preview(picture.thumbnail) {
        ZoomableImage(
          image: image, showsControls: true,
          imageLabel: Text(
            "Mind map of \(title)", tableName: "MindMaps")
        )
        .id(picture.url)
        .toolbar {
          if let original {
            ToolbarItem(placement: .primaryAction) {
              ShareLink(
                item: Image(uiImage: original),
                preview: SharePreview(title, image: Image(uiImage: original)))
            }
          }
        }
      } else if load.failed(picture.url) {
        StateMessage {
          Label {
            Text(
              "We couldn’t reach the server.", tableName: "MindMaps",
              comment: "A map that failed to load")
          } icon: {
            Image(systemName: "wifi.exclamationmark")
          }
        }
        .lonePage()
      } else {
        PageLoading()
      }
    }
    .task(id: load.key(picture.url)) {
      await load.load(picture.url)
    }
  }
}
