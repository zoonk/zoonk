import SwiftUI

struct ProductScreen: View {
  @Environment(BrandsStore.self) private var store
  @State private var visit = FollowVisit()
  @State private var people = CompanyPeopleVisit()
  @State private var tab: ProductTab
  let slug: String
  let brandSlug: String

  init(slug: String, brandSlug: String, tab: ProductTab) {
    self.slug = slug
    self.brandSlug = brandSlug
    _tab = State(initialValue: tab)
  }

  var body: some View {
    let read = store.product(slug: slug, brandSlug: brandSlug)
    Group {
      switch read.state {
      case .loaded(let product): page(product)
      case .failed(.notFound), .empty: NotFoundView()
      case .failed: BrandPageFailure { await read.refresh() }
      case .idle, .loading: PageLoading()
      }
    }
    .loads(read)
    .followVisit(visit)
    .barTitleAfterHero(read.value?.summary.name ?? "")
  }

  private func page(_ product: BrandProduct) -> some View {
    let summary = product.summary
    let brand = product.brand
    let site =
      brand.kind == .company
      ? URL(string: "https://\(brand.slug).zoonk.app")?.appending(path: "products/\(summary.slug)")
      : nil
    return ProfileColumns {
      Section {
        ProfileHeading(name: summary.name, line: summary.line) {
          CompanyMark(summary, size: 52)
        } facts: {
          FlowLayout(spacing: 16, rowSpacing: 0) {
            if let url = product.website { ProfileWebsite(url: url) }
            if let url = product.helpURL {
              Link(destination: url) {
                Text("Help", tableName: "Brands", comment: "[support] A product’s help site.")
                  .frame(
                    minHeight: minimumRowHeight)
              }
            }
          }
        }
      }
      .sectionSpacing(12)
      Section {
        ProfileTabs(name: summary.name, tab: $tab) {
          Text("About", tableName: "Brands", comment: "A product and what it does.").tag(
            ProductTab.about)
          Text("Updates", tableName: "Brands", comment: "What’s new in the product.").tag(
            ProductTab.updates)
          Text("Jobs", tableName: "Brands").tag(ProductTab.jobs)
          Text("People", tableName: "Brands", comment: "[on-zoonk] People at a company.").tag(
            ProductTab.people)
        }
      }
      .sectionSpacing(20)
    } details: {
      switch tab {
      case .about: about(product)
      case .updates: updates(product)
      case .jobs: CompanyJobs(brand: brand, product: summary)
      case .people: CompanyPeople(visit: people, brand: brand, product: summary)
      }
    }
    .onVisitEnd { people.next.leave() }
    .toolbar { ProfileActions(brand: brand, product: summary, site: site) }
    .loads(tab == .jobs ? [store.jobs(brandSlug: brand.slug)] : [], refreshable: false)
  }

  @ViewBuilder private func about(_ product: BrandProduct) -> some View {
    // Written in another language only, or just added.
    if product.about == nil && product.uses.isEmpty && product.more.isEmpty
      && product.howTo.isEmpty
    {
      NoCourses()
    }
    if let about = product.about {
      Section { Text(verbatim: about).typeStyle(.reading).listRowSeparator(.hidden) }
    }
    ForEach(product.uses) { use in
      Section {
        ForEach(use.courses) { course in BrandCourseRow(course: course, company: product.brand) }
      } header: {
        SectionTitle(Text(verbatim: use.title), role: .section)
        if let line = use.line {
          Text(verbatim: line).typeStyle(.body).foregroundStyle(.mutedForeground)
        }
      }
    }
    if !product.howTo.isEmpty {
      Section {
        ForEach(Array(product.howTo.enumerated()), id: \.element.id) { index, course in
          BrandCourseRow(course: course, company: product.brand, step: index + 1)
        }
      } header: {
        SectionTitle(
          Text(
            "How to use \(product.summary.name)", tableName: "Brands",
            comment:
              "Over the numbered courses that teach one product to someone who has it. The value is its name."
          ), role: .section)
      }
    }
    if !product.more.isEmpty {
      Section {
        ForEach(product.more) { course in BrandCourseRow(course: course, company: product.brand) }
      } header: {
        SectionTitle(
          product.uses.isEmpty
            ? Text("Courses", tableName: "Brands")
            : Text(
              "More courses", tableName: "Brands", comment: "Other courses about the product."),
          role: .section)
      }
    }
  }

  @ViewBuilder private func updates(_ product: BrandProduct) -> some View {
    if product.updates.isEmpty {
      ProfileEmpty(
        icon: "sparkles",
        title: Text("Nothing new yet", tableName: "Brands", comment: "The product has no updates."),
        detail: Text(
          "Follow \(product.summary.name) to hear what comes out next.", tableName: "Brands",
          comment: "Under the empty list of updates. The value is the product name."))
    } else {
      Section {
        ForEach(product.updates) { item in
          let row = ListRow(item.title) {
            RowSymbol("sparkles")
          } trailing: {
            Text(verbatim: item.date)
          }
          if let id = item.courseID {
            PageLink(route: .course(courseId: id, title: item.title)) { row }
          } else {
            row
          }
        }
      }
    }
  }
}

extension ProductUpdate {
  fileprivate var date: String {
    PlanDate.format(
      PlanDate.isoDate(publishedAt), isMonthOnly ? .rowMonth : .row, today: PlanDate.today())
  }
}
