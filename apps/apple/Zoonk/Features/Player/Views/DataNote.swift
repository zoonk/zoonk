import SwiftUI

/// Main's `DataNote`: a nil `source` means the numbers are a made-up example.
struct DataNote: View {
  let source: String?
  var url: URL?

  var body: some View {
    Group {
      if let source {
        Text("Source: \(name(source))", tableName: "Player")
      } else {
        Text("Example numbers, not real data", tableName: "Player")
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .tint(.mutedForeground)
  }

  private func name(_ source: String) -> AttributedString {
    var name = AttributedString(source)

    if let url {
      name.link = url
      name.underlineStyle = .single
    }

    return name
  }
}
