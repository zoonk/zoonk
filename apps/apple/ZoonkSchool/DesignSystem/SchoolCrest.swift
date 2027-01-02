import SwiftUI

/// A school's own mark, or its initials on its color, in letters everybody can read whatever color it
/// picked. `isNamed` says whose it is where no name is beside it.
struct SchoolCrest: View {
  let name: String
  let color: String?
  let url: URL?
  var size = 28.0
  var isNamed = false

  var body: some View {
    let mark = CompanyMark(
      Brand(
        id: name, slug: "", name: name, kind: .company, logoURL: url,
        color: color.flatMap(BrandColor.init)),
      size: size
    )
    .readable()
    // As a face does, it stays its size beside larger words, which need the room.
    .dynamicTypeSize(.large)

    if isNamed {
      ZStack { mark }
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: name))
    } else {
      mark
    }
  }
}

extension SchoolCrest {
  func sized(_ size: Double) -> SchoolCrest {
    var crest = self
    crest.size = size
    return crest
  }

  init(_ school: SchoolHere, size: Double = 28, isNamed: Bool = false) {
    self.init(
      name: school.name, color: school.color, url: school.crestURL, size: size, isNamed: isNamed)
  }

  init(_ school: ClassNumbers.School) {
    self.init(name: school.name, color: school.color, url: school.crestURL)
  }
}
