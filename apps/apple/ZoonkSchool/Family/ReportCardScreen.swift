import PDFKit
import SwiftUI
import ZoonkSchoolsAPI

/// The report card as the school prints it, to look at, share or print. Another school asks for it
/// when a child changes schools.
struct ReportCardPage: SchoolPage {
  let childID: String
  let childName: String
  /// What this school calls it, such as "Boletim".
  let title: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { ReportCardScreen(page: self) }
}

private struct PrintedCard {
  let document: PDFDocument
  let data: Data
  let file: URL
}

private struct ReportCardScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let page: ReportCardPage

  @State private var reading = VisitRequest<Bool>()
  @State private var card: PrintedCard?
  @State private var printAnchor = PrintAnchor()

  private var name: String { "\(page.title) \(page.childName)" }

  var body: some View {
    Group {
      if let card {
        PaperView(document: card.document)
          .ignoresSafeArea(edges: .horizontal)
          .accessibilityLabel(Text(verbatim: name))
          .bottomBar { actions(card) }
      } else if reading.outcome == false {
        PageLoadFailure {
          Label {
            Text("This page didn’t load", tableName: "Family")
          } icon: {
            Image(systemName: "wifi.slash")
          }
        } retry: {
          read()
        }
      } else {
        PageLoading()
      }
    }
    .navigationTitle(Text(verbatim: page.title))
    .toolbarTitleDisplayMode(.inline)
    .toolbar(.hidden, for: .tabBar)
    .onAppear { if card == nil { read() } }
    .onVisitEnd { reading.leave() }
  }

  @ViewBuilder private func actions(_ card: PrintedCard) -> some View {
    Button {
      PrintSheet.print(card.data, jobName: name, from: printAnchor.view)
    } label: {
      Label {
        Text("Print", tableName: "Family", comment: "Prints report cards.")
      } icon: {
        Image(systemName: "printer")
      }
      .background { PrintAnchorView(anchor: printAnchor) }
    }
    .buttonStyle(.outline)

    ShareLink(item: card.file, preview: SharePreview(name)) {
      Label {
        Text("Share", tableName: "Family")
      } icon: {
        Image(systemName: "square.and.arrow.up")
      }
    }
    .buttonStyle(.mainAction)
  }

  private func read() {
    reading.run {
      guard let data = await dependencies.family.reportCard(page.childID),
        let document = PDFDocument(data: data),
        let file = try? dependencies.papers.keep(name, data)
      else {
        return false
      }

      if !Task.isCancelled { card = PrintedCard(document: document, data: data, file: file) }
      return true
    }
  }
}

/// The paper as wide as the screen, and closer with two fingers or two taps.
private struct PaperView: UIViewRepresentable {
  let document: PDFDocument

  func makeUIView(context: Context) -> PDFView {
    let view = PDFView()
    view.displayMode = .singlePageContinuous
    view.autoScales = true
    // White paper needs a page that isn't.
    view.backgroundColor = UIColor(resource: .muted)
    view.document = document
    return view
  }

  func updateUIView(_ view: PDFView, context: Context) {
    if view.document !== document { view.document = document }
  }
}
