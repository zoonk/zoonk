import SwiftUI

/// What a drawing's numbers are: an official table's, the learner's own file's, or made up.
struct DataNote: View {
  let source: String?
  var url: URL?
  var fileId: String?
  var fileName: String?
  /// Whoever wrote the numbers vouches for `source`, so its name is enough without an address.
  var isNamed = false

  var body: some View {
    Group {
      if fileId != nil {
        if let fileName {
          Text(
            "From \(fileName)", tableName: "Player",
            comment:
              "[from-file] Under a chart of the person's own numbers: the name of the file they sent, such as sales.csv."
          )
        } else {
          Text(
            "From your file", tableName: "Player",
            comment:
              "Under a chart of the person's own numbers, when their file has no name to show.")
        }
      } else if let source, let url {
        Text("Source: \(name(source, url: url))", tableName: "Player")
      } else if let source, isNamed {
        Text("Source: \(AttributedString(source))", tableName: "Player")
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
