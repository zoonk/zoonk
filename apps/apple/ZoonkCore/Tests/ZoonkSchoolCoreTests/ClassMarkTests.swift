import Foundation
import Testing

@testable import ZoonkSchoolCore

/// The web's own table, so a class has one short name on every screen.
struct ClassMarkTests {
  private struct Row: Decodable {
    let mark: String
    let name: String
  }

  @Test
  func everyNameOfTheWebsTable() throws {
    let root = (0..<5).reduce(URL(filePath: #filePath)) { url, _ in url.deletingLastPathComponent()
    }
    let table = root.deletingLastPathComponent()
      .appending(path: "packages/core/src/schools/classes/class-marks.json")
    let rows = try JSONDecoder().decode([Row].self, from: Data(contentsOf: table))
    #expect(!rows.isEmpty)

    for row in rows { #expect(classMark(row.name) == row.mark, "\(row.name)") }
  }
}
