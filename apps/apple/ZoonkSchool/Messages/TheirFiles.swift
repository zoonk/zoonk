import QuickLook
import SwiftUI

/// Every photo and paper a family sent back, in the order they came. Whoever may not open them sees
/// that they did.
struct TheirFiles: View {
  let deliveryID: String
  /// Each one's name at the school, such as `paper-0.webp`.
  let papers: [String]
  var mayOpen = true
  /// Drawn as what somebody said in a talk: this person, or the other one.
  var isMine: Bool?

  var body: some View {
    VStack(alignment: isMine == true ? .trailing : .leading, spacing: isMine == nil ? 4 : 6) {
      ForEach(Array(papers.enumerated()), id: \.element) { index, name in
        TheirFile(
          path: "message-files/\(deliveryID)/\(name)", file: HandedInFile(sent: name),
          number: index + 1, mayOpen: mayOpen, isMine: isMine)
      }
    }
  }
}

private struct TheirFile: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opening = VisitRequest<Bool>()
  @State private var opened: URL?

  let path: String
  let file: HandedInFile
  let number: Int
  let mayOpen: Bool
  let isMine: Bool?

  var body: some View {
    if mayOpen {
      VStack(alignment: isMine == true ? .trailing : .leading, spacing: 4) {
        Button(action: open) { label }
          .buttonStyle(.plain)
          .disabled(opening.isRunning)

        if opening.outcome == false {
          FailureLine(
            message: LocalizedStringResource("That file couldn’t be opened", table: "Messages"))
        }
      }
      .quickLookPreview($opened)
      // The copy it's shown from goes as soon as it's closed.
      .onChange(of: opened) { shown, _ in
        if let shown { dependencies.schoolFiles.forget(shown) }
      }
      .onVisitEnd { opening.leave() }
    } else {
      label
    }
  }

  @ViewBuilder private var label: some View {
    let label = Label {
      Text(verbatim: file.kind.label(number))
    } icon: {
      ZStack {
        Image(systemName: "paperclip").opacity(opening.isRunning ? 0 : 1)
        if opening.isRunning {
          ProgressView().tint(isMine == true ? Color(.primaryForeground) : nil)
        }
      }
    }

    if let isMine {
      label
        .typeStyle(.reading)
        .saidBubble(isMine: isMine)
    } else {
      label
        .typeStyle(.rowTitle)
        .frame(minHeight: minimumRowHeight)
        .contentShape(.rect)
    }
  }

  private func open() {
    let files = dependencies.schoolFiles
    let ending = (file.name as NSString).pathExtension
    opening.run {
      opened = await files.document(path, named: "\(file.kind.label(number)).\(ending)")
      return opened != nil
    }
  }
}

extension HandedInFile {
  fileprivate init(sent name: String) {
    self.init(kind: (name as NSString).pathExtension == "webp" ? .photo : .file, name: name)
  }
}
