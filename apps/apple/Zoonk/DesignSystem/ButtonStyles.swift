import SwiftUI

/// Main's buttons on a native `Button`, which keeps its role, keyboard shortcut, VoiceOver and
/// pointer behavior. `controlSize` picks main's sizes: `.large` for a screen's action (44pt),
/// `.regular` (36pt), `.small` beside text (30pt). A destructive role draws main's destructive
/// button in any of them; `.icon` on any of them is main's square icon button (`size="icon"`), and
/// `.onEdge(_:)` on a ghost one is main's `edge`. Glass stays on floating controls and toolbar
/// items. Each shows its label and the one icon it carries, before its words or, with
/// `.labelStyle(.trailingIcon)`, after them; the main action that Return presses carries none, as
/// main's `EnterButton` takes none.
struct ZoonkButtonStyle: ButtonStyle {
  enum Variant {
    /// Ink fill: one per area.
    case main
    /// See-through with the stronger line: main's `outline`.
    case outline
    /// No line: main's `ghost`, a quiet option beside or under the main action.
    case ghost

    /// As every platform's layout captures name a button's look.
    var layoutName: String {
      switch self {
      case .main: "filled"
      case .outline: "outline"
      case .ghost: "ghost"
      }
    }
  }

  let variant: Variant
  var isIcon = false
  var edge: HorizontalEdge?
  var isTight = false
  var isRound = false

  /// Main's `size="icon"`: a square as tall as the size, for a label that is only an icon.
  var icon: ZoonkButtonStyle {
    var style = self
    style.isIcon = true
    return style
  }

  /// A ghost button's label lines up with the column while its pressed box hangs past the edge.
  func onEdge(_ edge: HorizontalEdge?) -> ZoonkButtonStyle {
    var style = self
    style.edge = edge
    return style
  }

  var endsRow: ZoonkButtonStyle { onEdge(.trailing) }

  var round: ZoonkButtonStyle {
    var style = icon
    style.isRound = true
    return style
  }

  /// Main's `px-3` on a large button, for the quieter of two answers on a phone's bar, so the main
  /// action beside it keeps the larger part.
  var tight: ZoonkButtonStyle { ZoonkButtonStyle(variant: variant, isTight: true) }

  func makeBody(configuration: Configuration) -> some View {
    ZoonkButton(
      configuration: configuration, variant: variant, isIcon: isIcon, edge: edge,
      isTight: isTight, isRound: isRound
    )
    .layoutAction(configuration.role == .destructive ? "destructive" : variant.layoutName)
  }

  /// A button's height at a control size, for text that stands in a button's place.
  static func height(_ controlSize: ControlSize) -> CGFloat {
    switch controlSize {
    case .mini: 24
    case .small: 30
    case .regular: 36
    case .extraLarge: 56
    default: 44
    }
  }

  /// A labeled button's least height: its size's, or taller where its one line of words grows with
  /// the text size, for a face drawn outside a button that stands in one's place.
  static func minHeight(_ controlSize: ControlSize, at dynamicTypeSize: DynamicTypeSize)
    -> CGFloat
  {
    max(
      height(controlSize),
      typeStyle(controlSize).rowHeight(dynamicTypeSize) + 2 * verticalPadding)
  }

  static func typeStyle(_ controlSize: ControlSize) -> TypeStyle {
    controlSize <= .small ? .smallButton : .button
  }

  static let verticalPadding: CGFloat = 6

  /// Main's 16px icon, grown with the button's words: the room a labeled button keeps for its icon.
  static func iconBox(_ typeStyle: TypeStyle = .button, at dynamicTypeSize: DynamicTypeSize)
    -> CGFloat
  {
    16 * typeStyle.pointSize(dynamicTypeSize) / typeStyle.size
  }

  /// Main's `gap-1`, `gap-1.5` and `gap-2`, between a button's icon and its words.
  static func iconGap(_ controlSize: ControlSize) -> CGFloat {
    switch controlSize {
    case .mini, .small: 4
    case .regular: 6
    default: 8
    }
  }

  static func horizontalPadding(_ controlSize: ControlSize) -> CGFloat {
    switch controlSize {
    case .mini, .small: 10
    case .regular: 12
    default: 16
    }
  }
}

extension View {
  /// Onboarding's one other action on a phone: muted text on its own line above the main one.
  func quietAction() -> some View {
    buttonStyle(.ghost).buttonTone(.quiet)
      .containerValue(\.isBarQuiet, true)
  }
}

extension ButtonStyle where Self == ZoonkButtonStyle {
  static var mainAction: ZoonkButtonStyle { ZoonkButtonStyle(variant: .main) }
  static var outline: ZoonkButtonStyle { ZoonkButtonStyle(variant: .outline) }
  static var ghost: ZoonkButtonStyle { ZoonkButtonStyle(variant: .ghost) }
}

extension View {
  func wholeButtonLabel(enabled: Bool = true) -> some View {
    modifier(WholeButtonLabel(enabled: enabled))
  }
}

/// Japanese has no spaces for SwiftUI to wrap at. Use the largest size that holds the whole
/// action, as a title does with its widest word. If even the default size won't fit, let it wrap.
private struct WholeButtonLabel: ViewModifier {
  let enabled: Bool
  @Environment(\.locale) private var locale
  @Environment(\.dynamicTypeSize) private var size

  func body(content: Content) -> some View {
    if enabled && locale.language.languageCode == .japanese && size > .large {
      ViewThatFits(in: .horizontal) {
        content
        content.dynamicTypeSize(...DynamicTypeSize.accessibility4)
        content.dynamicTypeSize(...DynamicTypeSize.accessibility3)
        content.dynamicTypeSize(...DynamicTypeSize.accessibility2)
        content.dynamicTypeSize(...DynamicTypeSize.accessibility1)
        content.dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        content.dynamicTypeSize(...DynamicTypeSize.xxLarge)
        content.dynamicTypeSize(...DynamicTypeSize.xLarge)
        content.dynamicTypeSize(...DynamicTypeSize.large)
        content
      }
    } else {
      content
    }
  }
}

private struct ZoonkButton: View {
  @Environment(\.isEnabled) private var isEnabledHere
  @Environment(\.isBusy) private var isBusy
  @Environment(\.controlSize) private var controlSize
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.buttonSizing) private var sizing
  @Environment(\.mainActionFillsRow) private var fillsRow
  @Environment(\.mainActionMinWidth) private var mainMinWidth
  @Environment(\.controlsShareHeight) private var sharesHeight
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.buttonTone) private var tone
  @Environment(\.colorSchemeContrast) private var contrast

  let configuration: ButtonStyleConfiguration
  let variant: ZoonkButtonStyle.Variant
  let isIcon: Bool
  let edge: HorizontalEdge?
  let isTight: Bool
  let isRound: Bool

  var body: some View {
    let shape = RoundedRectangle(
      cornerRadius: isRound ? side / 2 : isSmall && !isIcon ? Radius.md : Radius.lg,
      style: .continuous)

    configuration.label
      // A button's icon stays at its words when they wrap, never above them as a row's does.
      .environment(\.labelIconStacks, false)
      // A list would set the icon in a column of its own, far from its words.
      .labelReservedIconWidth(iconBox)
      .labelIconToTitleSpacing(ZoonkButtonStyle.iconGap(controlSize))
      .environment(\.buttonIconBox, isIcon ? nil : iconBox)
      .typeStyle(typeStyle)
      .wholeButtonLabel(enabled: !isIcon)
      .multilineTextAlignment(.center)
      .foregroundStyle(label)
      .padding(.horizontal, isIcon ? 0 : horizontalPadding)
      .padding(.vertical, isIcon ? 0 : verticalPadding)
      .frame(
        minWidth: isIcon ? (edge == nil ? side : nil) : variant == .main ? mainMinWidth : nil,
        minHeight: side, maxHeight: sharesHeight ? .infinity : nil
      )
      .frame(maxWidth: fills && !isIcon ? .infinity : nil)
      .background {
        shape.fill(fill)
          .frame(width: isIcon && edge != nil ? side : nil)
      }
      .overlay {
        if variant == .outline && !isDestructive && (tone != .soft || contrast == .increased) {
          shape.strokeBorder(tone == .warning ? Color.warning : Color(.input))
        }
      }
      .opacity(isEnabled || (variant == .main && !isDestructive) ? 1 : 0.5)
      .opacity(isPressed && reduceMotion ? 0.8 : 1)
      .scaleEffect(isPressed && !reduceMotion ? 0.97 : 1)
      .animation(.easeOut(duration: 0.15), value: isPressed)
      .contentShape(MinimumHitArea())
      .padding(.leading, edge == .leading && !isIcon ? -horizontalPadding : 0)
      .padding(.trailing, edge == .trailing && !isIcon ? -horizontalPadding : 0)
  }

  private var fills: Bool { sizing == .flexible || (variant == .main && fillsRow) }

  private var horizontalPadding: CGFloat {
    let padding = ZoonkButtonStyle.horizontalPadding(controlSize)
    return isTight ? min(padding, 12) : padding
  }

  /// A busy button keeps its look even where its container is disabled, such as a form that locks
  /// while its answer saves: only its spinner says it's working.
  private var isEnabled: Bool { isEnabledHere || isBusy }

  private var isPressed: Bool { configuration.isPressed && !isBusy }

  private var isSmall: Bool { controlSize <= .small }

  private var isDestructive: Bool { configuration.role == .destructive }

  private var typeStyle: TypeStyle { ZoonkButtonStyle.typeStyle(controlSize) }

  private var iconBox: CGFloat {
    ZoonkButtonStyle.iconBox(typeStyle, at: dynamicTypeSize)
  }

  private let verticalPadding = ZoonkButtonStyle.verticalPadding

  /// The button's least height, and an icon button's side: as tall as a labeled button beside it,
  /// whose one line grows with the text size, so a bar's buttons stay one height and read in
  /// order.
  private var side: CGFloat { ZoonkButtonStyle.minHeight(controlSize, at: dynamicTypeSize) }

  private var label: Color {
    if isDestructive {
      return .destructiveText
    }

    if variant == .main {
      return isEnabled ? Color(.primaryForeground) : .mutedForeground
    }

    switch tone {
    case .warning: return .warningText
    case .quiet: return .mutedForeground
    case .neutral, .soft: return Color(.foreground)
    }
  }

  private var fill: Color {
    if isDestructive {
      return variant == .ghost && !isPressed ? .clear : .destructiveSoft
    }

    switch variant {
    case .main:
      return isEnabled ? Color(.primary).opacity(isPressed ? 0.8 : 1) : Color(.secondary)
    case .outline, .ghost:
      return isPressed ? .muted : tone == .soft ? .selectedTint : .clear
    }
  }
}

/// Main's `iconPosition="end"`: the words, then the icon, at the button's icon gap, for an icon that
/// says where the press leads (forward, out to another app, a menu that opens).
struct TrailingIconLabelStyle: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    TrailingIconLabel(configuration: configuration)
  }
}

extension LabelStyle where Self == TrailingIconLabelStyle {
  static var trailingIcon: TrailingIconLabelStyle { TrailingIconLabelStyle() }
}

private struct TrailingIconLabel: View {
  @Environment(\.controlSize) private var controlSize

  let configuration: LabelStyleConfiguration

  var body: some View {
    HStack(spacing: ZoonkButtonStyle.iconGap(controlSize)) {
      configuration.title
      configuration.icon
    }
  }
}

/// Grows a button's hit area to 44pt in each direction it's shorter than that, as main's `hit-area` does, and
/// no further, so buttons side by side don't share the space between them.
struct MinimumHitArea: Shape {
  func path(in rect: CGRect) -> Path {
    Path(rect.insetBy(dx: -max(0, (44 - rect.width) / 2), dy: -max(0, (44 - rect.height) / 2)))
  }
}

/// For links closer together than that, as main's `hit-area-nearest`: a tap between two opens the
/// nearest. Each reaches back halfway to the one before it and on until it has its 44pt, and the
/// next one lies over the rest. They sit 16 to 20pt apart side by side and 6pt from line to line.
struct NearestHitArea: Shape {
  func path(in rect: CGRect) -> Path {
    Path(
      CGRect(
        x: rect.minX - 9, y: rect.minY - 3, width: max(rect.width + 18, 44),
        height: max(rect.height + 6, 44)))
  }
}

extension View {
  /// Controls side by side are one height: when a button's label wraps or a field beside it is
  /// taller, the row's buttons grow with it.
  func controlsShareHeight() -> some View {
    environment(\.controlsShareHeight, true)
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// Main's toned outline (`border-warning text-warning-text`), for a toggle whose on state is a
/// warning, such as a mock exam question the learner isn't sure of. `quiet` is onboarding's one
/// other action, muted text over the main one. `soft` is main's `bg-selected-tint`, a quiet fill in
/// the line's place, for the buddy's button while it offers help.
enum ButtonTone {
  case neutral
  case warning
  case quiet
  case soft
}

extension View {
  func buttonTone(_ tone: ButtonTone) -> some View {
    environment(\.buttonTone, tone)
  }
}

extension EnvironmentValues {
  @Entry fileprivate var controlsShareHeight = false
  @Entry fileprivate var buttonTone = ButtonTone.neutral

  /// One main action per screen: set where the screen's bar holds it, so a button that would be the
  /// main action elsewhere (a notice's retry, a suggestion's answer) is secondary beside it. Each
  /// presented screen starts without it: its own bar is the one on it.
  @Entry var barHoldsMainAction = false
}

extension View {
  /// The main action's fill, or the outline once the screen's bar holds the main action.
  func mainActionUnlessBarHoldsOne() -> some View {
    modifier(MainActionUnlessBarHoldsOne())
  }
}

private struct MainActionUnlessBarHoldsOne: ViewModifier {
  @Environment(\.barHoldsMainAction) private var barHoldsMainAction

  func body(content: Content) -> some View {
    content.buttonStyle(ZoonkButtonStyle(variant: barHoldsMainAction ? .outline : .main))
  }
}
