import SwiftUI

/// What a drawing's numbers are: an official table's, the learner's own file's, or made up.
struct DataNote: View {
  let source: String?
  var url: URL?
  var fileId: String?
  var fileName: String?

  var body: some View {
    Group {
      if fileId != nil {
        if let fileName {
          Text("From \(fileName)", tableName: "Player")
        } else {
          Text("From your file", tableName: "Player")
        }
      } else if let source, let url {
        Text("Source: \(name(source, url: url))", tableName: "Player")
      } else {
        Text("Example numbers, not real data", tableName: "Player")
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .tint(.mutedForeground)
    .padding(.top, 8)
  }

  private func name(_ source: String, url: URL) -> AttributedString {
    var name = AttributedString(source)
    name.link = url
    name.underlineStyle = .softLink
    return name
  }
}
