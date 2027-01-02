import SwiftUI

/// Main's color roles from `globals.css`, which `pnpm palette` writes to
/// `Resources/Assets.xcassets/Palette` with light, dark and both more-contrast appearances. A mark,
/// fill or icon takes a role; colored words take its `-text` role. Ink and its pairs are
/// `Color(.foreground)`, `Color(.primary)` and `Color(.primaryForeground)`, since SwiftUI's own
/// `.foreground` and `.primary` styles have those names. What stands on a page in the page's own
/// color, such as a bar, takes `.page`.
extension ShapeStyle where Self == Color {
  static var success: Color { Color(.success) }
  static var successText: Color { Color(.successText) }
  static var destructive: Color { Color(.destructive) }
  static var destructiveText: Color { Color(.destructiveText) }
  /// Main's soft error fill: `bg-destructive/10`, and `/20` in dark.
  static var destructiveSoft: Color {
    Color(
      UIColor { traits in
        UIColor(resource: .destructive).resolvedColor(with: traits)
          .withAlphaComponent(traits.userInterfaceStyle == .dark ? 0.2 : 0.1)
      })
  }
  static var warning: Color { Color(.warning) }
  static var warningText: Color { Color(.warningText) }
  static var brain: Color { Color(.brain) }
  static var brainText: Color { Color(.brainText) }
  static var energy: Color { Color(.energy) }

  static var mutedForeground: Color { Color(.mutedForeground) }
  static var faint: Color { Color(.faint) }
  /// Main's `bg-background` for boxes and fields matches the native page.
  static var boxBackground: Color { Color(.systemBackground) }
  static var card: Color { Color(.card) }
  static var popover: Color { Color(.popover) }
  static var muted: Color { Color(.muted) }
  static func studyTrack(_ contrast: ColorSchemeContrast) -> Color {
    Color(.foreground).opacity(contrast == .increased ? 0.5 : 0.2)
  }
  static var surface3: Color { Color(.surface3) }
  static var border: Color { Color(.border) }
  static var input: Color { Color(.input) }
  static var selectedTint: Color { Color(.selectedTint) }

  static var vizAccent: Color { Color(.vizAccent) }
  static var vizAccentSoft: Color { Color(.vizAccentSoft) }
  static var vizAccentText: Color { Color(.vizAccentText) }
  static var vizHighlight: Color { Color(.vizHighlight) }
  static var vizHighlightSoft: Color { Color(.vizHighlightSoft) }
  static var vizHighlightText: Color { Color(.vizHighlightText) }
  static var vizSecondary: Color { Color(.vizSecondary) }
  static var vizSecondarySoft: Color { Color(.vizSecondarySoft) }
  static var vizSecondaryText: Color { Color(.vizSecondaryText) }
  static var vizSeries4: Color { Color(.vizSeries4) }
  static var vizSeries5: Color { Color(.vizSeries5) }
  static var vizSeries6: Color { Color(.vizSeries6) }
  static var vizStep1: Color { Color(.vizStep1) }
  static var vizStep2: Color { Color(.vizStep2) }
  static var vizStep3: Color { Color(.vizStep3) }
  static var vizStep4: Color { Color(.vizStep4) }
  static var vizStep5: Color { Color(.vizStep5) }
  static var vizGrid: Color { Color(.vizGrid) }
}

/// The surface the view stands on: a page is black in dark, as the system paints a plain list's
/// rows, and main's `background` in light and more contrast. A sheet is main's `background`.
struct PageStyle: ShapeStyle {
  func resolve(in environment: EnvironmentValues) -> Color { environment.pageColor }
}

extension ShapeStyle where Self == PageStyle {
  static var page: PageStyle { PageStyle() }
}

extension EnvironmentValues {
  @Entry var pageColor = Color(.systemBackground)
}
