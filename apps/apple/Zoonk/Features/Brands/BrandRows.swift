import SwiftUI

/// A followed brand with its newest thing. Opening it takes its dot away. The course that teaches it
/// opens only while it's new, so the brand's page, where someone unfollows, stays in reach.
struct FollowedBrandRow: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store

  let followed: FollowedBrand

  var body: some View {
    Button {
      if followed.isNew {
        store.openNews(followed.id)
      }

      if followed.isNew, let news = followed.news, let courseID = news.courseID {
        router.open(.course(courseId: courseID, title: news.title))
      } else {
        router.open(.brand(slug: followed.brand.slug))
      }
    } label: {
      ListRow(
        Text(verbatim: followed.brand.name),
        description: followed.news.map { Text(verbatim: $0.title) },
        stacksValue: false, valuePart: .glyphs
      ) {
        CompanyMark(followed.brand)
      } trailing: {
        if followed.isNew {
          NewMark()
        }
      }
      .disclosureChevron()
    }
    .tint(.primary)
    .brandRowInsets()
  }
}

/// Something from a brand the person hasn't opened yet.
private struct NewMark: View {
  @ScaledMetric(relativeTo: .body) private var size = 8.0

  var body: some View {
    Circle()
      .fill(.success)
      .frame(width: size, height: size)
      .accessibilityElement()
      .accessibilityLabel(
        Text(
          "New", tableName: "Brands",
          comment:
            "Read by screen readers for the dot beside a brand with something the person hasn't opened yet."
        ))
  }
}

/// A brand the person doesn't follow, with Follow at its end; without `follows`, only its page.
struct MoreBrandRow: View {
  @Environment(AppRouter.self) private var router

  let brand: Brand
  let follows: Bool

  var body: some View {
    AccessibilityStack(spacing: 12) {
      Button {
        router.open(.brand(slug: brand.slug))
      } label: {
        let row = ListRow(Text(verbatim: brand.name), description: brand.rowLine) {
          CompanyMark(brand)
        }

        if follows {
          row.contentShape(.rect)
        } else {
          row.disclosureChevron()
        }
      }
      .tint(.primary)

      if follows {
        FollowButton(brand: brand)
      }
    }
    .brandRowInsets()
  }
}

extension Brand {
  /// Under its name in a list.
  var rowLine: Text? {
    switch kind {
    case .company: line.map { Text(verbatim: $0) }
    case .zoonk: line.map { Text(verbatim: $0) } ?? Text("Made by Zoonk", tableName: "Brands")
    }
  }

  /// Under the box on its page, when Zoonk made it.
  var madeByNote: Text? {
    guard kind == .zoonk else { return nil }
    return Text(
      "Made by Zoonk, not by \(name).", tableName: "Brands",
      comment:
        "Under the box on the page of a brand that didn't make it. The value is the company's name."
    )
  }
}

extension View {
  /// Main's `py-2`: the mark is taller than a row's words.
  fileprivate func brandRowInsets() -> some View {
    rowInsets(.all, 8)
  }
}
