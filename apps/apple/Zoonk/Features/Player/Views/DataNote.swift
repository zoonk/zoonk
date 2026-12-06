import SwiftUI

/// Main's `DataNote`: a nil `source` means the numbers are a made-up example.
struct DataNote: View {
  let source: String?
  var url: URL?

  var body: some View {
    Group {
      if let source, let url {
        Text("Source: \(name(source, url: url))", tableName: "Player")
      } else {
        Text("Example numbers, not real data", tableName: "Player")
          .padding(.top, 8)
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .tint(.mutedForeground)
  }

  private func name(_ source: String, url: URL) -> AttributedString {
    var name = AttributedString(source)
    name.link = url
    name.underlineStyle = .single
    return name
  }
}
