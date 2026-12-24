import SwiftUI

/// Main's subject palette (`[data-subject]` in `globals.css`): a mark, words and a tint per subject.
/// A course without one is `general`.
struct SubjectColors {
  let mark: Color
  let text: Color
  let tint: Color

  init(_ subject: CourseCategory?) {
    mark = Color(Self.mark(subject))
    text = Color(Self.text(subject))
    tint = Color(Self.tint(subject))
  }

  private static func mark(_ subject: CourseCategory?) -> ColorResource {
    switch subject {
    case nil: .subjectGeneral
    case .arts: .subjectArts
    case .business: .subjectBusiness
    case .communication: .subjectCommunication
    case .culture: .subjectCulture
    case .economics: .subjectEconomics
    case .engineering: .subjectEngineering
    case .exams: .subjectExams
    case .geography: .subjectGeography
    case .health: .subjectHealth
    case .history: .subjectHistory
    case .languages: .subjectLanguages
    case .law: .subjectLaw
    case .math: .subjectMath
    case .science: .subjectScience
    case .society: .subjectSociety
    case .tech: .subjectTech
    }
  }

  private static func text(_ subject: CourseCategory?) -> ColorResource {
    switch subject {
    case nil: .subjectGeneralText
    case .arts: .subjectArtsText
    case .business: .subjectBusinessText
    case .communication: .subjectCommunicationText
    case .culture: .subjectCultureText
    case .economics: .subjectEconomicsText
    case .engineering: .subjectEngineeringText
    case .exams: .subjectExamsText
    case .geography: .subjectGeographyText
    case .health: .subjectHealthText
    case .history: .subjectHistoryText
    case .languages: .subjectLanguagesText
    case .law: .subjectLawText
    case .math: .subjectMathText
    case .science: .subjectScienceText
    case .society: .subjectSocietyText
    case .tech: .subjectTechText
    }
  }

  private static func tint(_ subject: CourseCategory?) -> ColorResource {
    switch subject {
    case nil: .subjectGeneralTint
    case .arts: .subjectArtsTint
    case .business: .subjectBusinessTint
    case .communication: .subjectCommunicationTint
    case .culture: .subjectCultureTint
    case .economics: .subjectEconomicsTint
    case .engineering: .subjectEngineeringTint
    case .exams: .subjectExamsTint
    case .geography: .subjectGeographyTint
    case .health: .subjectHealthTint
    case .history: .subjectHistoryTint
    case .languages: .subjectLanguagesTint
    case .law: .subjectLawTint
    case .math: .subjectMathTint
    case .science: .subjectScienceTint
    case .society: .subjectSocietyTint
    case .tech: .subjectTechTint
    }
  }
}

struct SubjectGlyph: View {
  let subject: CourseCategory?

  var body: some View {
    RoundedRectangle(cornerRadius: 2, style: .continuous)
      .fill(SubjectColors(subject).mark)
      .frame(width: 8, height: 8)
      .accessibilityHidden(true)
  }
}

/// Main's `SubjectLabel`: a subject's words in its `-text` color on its tint.
struct SubjectLabel: View {
  let subject: CourseCategory?
  let words: Text

  var body: some View {
    let colors = SubjectColors(subject)
    words.chip(filled: true, fill: colors.tint, foreground: colors.text)
  }
}
