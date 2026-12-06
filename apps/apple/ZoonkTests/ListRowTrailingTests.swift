import Observation
import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class ListRowTrailingTests: XCTestCase {
  /// Today on iPad: a row whose width follows its words sat in one group with a chevron row in
  /// the other column. Its kept column was measured from its own edge, which the column moved,
  /// so it grew every frame and the app hung.
  func testARowThatHugsItsWordsSettlesBesideAChevronRow() async throws {
    let sizes = RowSizes()

    try show(
      HStack(alignment: .top, spacing: 40) {
        ListRow(Text(verbatim: "Plan"))
          .disclosureChevron()
          .frame(width: 300)

        ListRow(Text(verbatim: "Mistakes notebook")) {
          EmptyView()
        } trailing: {
          Text(verbatim: "3")
        }
        .fixedSize()
        .onGeometryChange(for: CGFloat.self, of: \.size.width) { sizes.plain = $0 }
      }
      .modifier(ListRowTrailingHost())
      .modifier(ListRowTrailingScope()))

    try await waitForTestCondition("The row never drew") { sizes.plain > 0 }
    try await Task.sleep(for: .milliseconds(300))
    let settled = sizes.plain
    try await Task.sleep(for: .milliseconds(300))

    XCTAssertEqual(sizes.plain, settled, "The row kept growing")
    XCTAssertLessThan(settled, 400)
  }

}

@MainActor
@Observable
private final class RowSizes {
  var plain: CGFloat = 0
}
