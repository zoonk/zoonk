import SwiftUI

struct JobFacts: View {
  let job: BrandJob

  var body: some View {
    let facts =
      job.places.compactMap(\.place)
      + [job.workMode?.name, job.employment?.name, job.pay?.amount].compactMap { $0 }
    FlowLayout(spacing: 12, rowSpacing: 4) {
      if !facts.isEmpty { FactSegments(facts) }
      if let language = job.language, let original = job.writtenIn, language != original,
        let url = job.applyURL
      {
        Link(destination: url) {
          Text(
            "Posted in \(Locale.appLanguage.languageName(original))", tableName: "Brands",
            comment: "Opens the job as the company posted it. The value is a language name."
          ).underline().frame(minHeight: minimumRowHeight).contentShape(.rect)
        }
      }
    }
  }
}

extension BrandJob.WorkMode {
  fileprivate var name: String {
    switch self {
    case .hybrid:
      String(localized: "Hybrid", table: "Brands", comment: "[work-mode] Some days at home.")
    case .onSite:
      String(
        localized: "On site", table: "Brands", comment: "[work-mode] Work at the company’s place.")
    case .remote:
      String(localized: "Remote", table: "Brands", comment: "[work-mode] Work from home.")
    }
  }
}

extension BrandJob.Employment {
  fileprivate var name: String {
    switch self {
    case .contract:
      String(
        localized: "Contract", table: "Brands", comment: "[employment] A job for a freelancer.")
    case .fullTime:
      String(localized: "Full time", table: "Brands", comment: "[employment] Job hours.")
    case .internship:
      String(localized: "Internship", table: "Brands", comment: "[employment] A type of job.")
    case .partTime:
      String(localized: "Part time", table: "Brands", comment: "[employment] Job hours.")
    case .temporary:
      String(localized: "Temporary", table: "Brands", comment: "[employment] A job that ends.")
    }
  }
}

extension JobPay {
  fileprivate var amount: String? {
    guard let minimum, let maximum, let currency else { return words }
    let whole = minimum.rounded() == minimum && maximum.rounded() == maximum
    let digits = whole ? 0 : 2
    let style = FloatingPointFormatStyle<Double>.Currency(code: currency, locale: .appLanguage)
      .precision(.fractionLength(digits))
    let bare = FloatingPointFormatStyle<Double>.number.locale(.appLanguage).precision(
      .fractionLength(digits))
    let range: String
    if minimum == maximum {
      range = minimum.formatted(style)
    } else if minimum.formatted(style.attributed).runs.first?.numberSymbol == .currency {
      range = "\(minimum.formatted(style))–\(maximum.formatted(bare))"
    } else {
      range = "\(minimum.formatted(bare))–\(maximum.formatted(style))"
    }
    switch period {
    case .hour:
      return String(
        localized: "\(range) an hour", table: "Brands",
        comment: "Hourly pay, with one amount or a range.")
    case .month:
      return String(
        localized: "\(range) a month", table: "Brands",
        comment: "Monthly pay, with one amount or a range.")
    case .year:
      return String(
        localized: "\(range) a year", table: "Brands",
        comment: "Annual pay, with one amount or a range.")
    case nil: return range
    }
  }
}

/// Main's `Fact`: a quiet name over what it is.
struct FactRow: View {
  let label: Text
  let value: Text

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      label
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)

      value
        .typeStyle(.reading.weight(.medium))
        .foregroundStyle(Color(.foreground))
    }
    .accessibilityElement(children: .combine)
  }
}
