import SwiftUI
import ZoonkSchoolsAPI

private typealias TownTest = ZoonkSchoolsAPI.Components.Schemas.TownTest
private typealias KeyToCheck = ZoonkSchoolsAPI.Components.Schemas.KeyToCheck

/// A town office's day while its schools take a test, as the web's: how far they are with the one
/// that ends first, then the others, then the keys to look at.
struct TownDay: View {
  let read: Resource<TownToday>

  var body: some View {
    if let day = read.value {
      if let first = day.tests.first {
        TestCard(
          days: first.days, title: first.title,
          about: Text(
            "\(first.done) of \(first.of) classes", tableName: "Today",
            comment: "How many classes finished a test, of all that have it."),
          share: first.of > 0 ? Double(first.done) / Double(first.of) : 0,
          action: Text(
            "Open", tableName: "Today", comment: "[open-action] Opens what waits for someone."),
          page: WebAddress.school("results/rounds/\(first.roundId)")
        ) {}
      }

      if day.tests.count > 1 || !day.keysToCheck.isEmpty {
        Section {
          ForEach(day.tests.dropFirst(), id: \.roundId) { test in
            WebPageRow(
              words: Text(verbatim: test.title), symbol: "list.clipboard", detail: test.days,
              detailStyle: .meta,
              page: WebAddress.school("results/rounds/\(test.roundId)"))
          }
          ForEach(day.keysToCheck, id: \.roundTestId) { key in
            WebPageRow(
              words: Text(
                "Answer key to check", tableName: "Today",
                comment:
                  "To whoever made a test: a teacher says the answer key of one of its questions is wrong."
              ), symbol: "key", detail: key.about, detailStyle: .meta,
              page: WebAddress.school("results/rounds/\(key.roundId)/\(key.roundTestId)"))
          }
        }
      }
    } else if read.lastReadFailed {
      Section { PartNotRead(read: read).listBlock() }
    }
  }
}

extension TownTest {
  fileprivate var days: String {
    SchoolDay.test(
      SchoolDay.near(lastDay, today: today), on: lastDay, opensOn: firstDay, today: today)
  }
}

extension KeyToCheck {
  /// "Mathematics, Grade 6".
  fileprivate var about: String {
    [subjectName.additionalProperties, gradeName.additionalProperties]
      .map { SchoolSubject.name($0, in: languages) }
      .joined(separator: ", ")
  }
}
