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

  /// A row without a chevron keeps the chevron's column, so its value ends where a sibling's does.
  func testARowKeepsItsSiblingsChevronColumn() async throws {
    let sizes = RowSizes()

    try show(
      VStack(spacing: 0) {
        ListRow(Text(verbatim: "Plan")) {
          EmptyView()
        } trailing: {
          Text(verbatim: "2")
            .onGeometryChange(for: CGFloat.self, of: { $0.frame(in: .global).maxX }) {
              sizes.chevronValueEnd = $0
            }
        }
        .disclosureChevron()

        ListRow(Text(verbatim: "Mistakes notebook")) {
          EmptyView()
        } trailing: {
          Text(verbatim: "3")
            .onGeometryChange(for: CGFloat.self, of: { $0.frame(in: .global).maxX }) {
              sizes.plainValueEnd = $0
            }
        }
      }
      .frame(width: 320)
      .modifier(ListRowTrailingHost())
      .modifier(ListRowTrailingScope()))

    try await waitForTestCondition("The rows never drew") {
      sizes.chevronValueEnd > 0 && sizes.plainValueEnd > 0
    }
    try await waitForTestCondition("The values don't share a column") {
      abs(sizes.chevronValueEnd - sizes.plainValueEnd) < 0.5
    }
  }

  func testASectionWithoutChevronsUsesItsFullWidth() async throws {
    let sizes = RowSizes()

    try show(
      ZoonkList {
        Section {
          ListRow(Text(verbatim: "Plan")) {
            EmptyView()
          } trailing: {
            Text(verbatim: "2")
              .onGeometryChange(for: CGFloat.self, of: { $0.frame(in: .global).maxX }) {
                sizes.chevronValueEnd = $0
              }
          }
          .disclosureChevron()
        }

        Section {
          ListRow(Text(verbatim: "Mistakes notebook")) {
            EmptyView()
          } trailing: {
            Text(verbatim: "3")
              .onGeometryChange(for: CGFloat.self, of: { $0.frame(in: .global).maxX }) {
                sizes.plainValueEnd = $0
              }
          }
        }
      })

    try await waitForTestCondition("The rows never drew") {
      sizes.chevronValueEnd > 0 && sizes.plainValueEnd > 0
    }

    try await Task.sleep(for: .milliseconds(300))
    XCTAssertGreaterThan(sizes.plainValueEnd - sizes.chevronValueEnd, 12)
  }
}

@MainActor
@Observable
private final class RowSizes {
  var plain: CGFloat = 0
  var chevronValueEnd: CGFloat = 0
  var plainValueEnd: CGFloat = 0
}
