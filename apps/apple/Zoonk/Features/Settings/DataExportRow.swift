import SwiftUI
import UniformTypeIdentifiers

struct DataExportRow: View {
  @State private var file: ExportFile?
  @State private var isExporting = false
  @State private var download = VisitRequest<Bool>()

  let title: String
  let filename: String
  let prepare: () async -> Data?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      AccessibilityStack(spacing: 12, stackedSpacing: 8) {
        ListRow(Text(verbatim: title))
          .frame(maxWidth: .infinity, alignment: .leading)

        let downloadLabel = String(
          localized: "Download", table: "Settings",
          comment: "Downloads a file of the learner's data")
        BusyButton(isBusy: download.isRunning, icon: .download) {
          download.run {
            guard let data = await prepare(), !Task.isCancelled else { return false }
            file = ExportFile(data: data)
            isExporting = true
            return true
          }
        } label: {
          Text(verbatim: downloadLabel)
        }
        .buttonStyle(.outline)
        .controlSize(.small)
        .accessibilityLabel(Text(verbatim: [downloadLabel, title].joinedFacts()))
        .accessibilityInputLabels([Text(verbatim: downloadLabel)])
      }

      if download.outcome == false {
        FailureLine(
          message: LocalizedStringResource(
            "We couldn't prepare the download. Try again.", table: "Settings")
        )
        .typeStyle(.body)
      }
    }
    .onDisappear { download.leave() }
    .fileExporter(
      isPresented: $isExporting, item: file, contentTypes: [.json], defaultFilename: filename
    ) { _ in
      file = nil
    }
  }

}

private struct ExportFile: Transferable {
  let data: Data

  static var transferRepresentation: some TransferRepresentation {
    DataRepresentation(exportedContentType: .json) { $0.data }
  }
}
