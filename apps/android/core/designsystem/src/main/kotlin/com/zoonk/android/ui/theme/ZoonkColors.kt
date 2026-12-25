package com.zoonk.android.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/** Only meanings no Material role carries; add one only with its token in `globals.css`. */
@Immutable
data class ZoonkColors(
    /** Quieter than `onSurfaceVariant`: an eyebrow, a stat's label, a list's numbers. */
    val faint: Color,
    /** Main's `ground`: a quiet band a shade lighter than `muted`, such as a placeholder or a course map's levels. */
    val ground: Color,
    /** Main's `secondary` button's fill ([com.zoonk.android.ui.components.SecondaryButton]); its words are ink. */
    val secondary: Color,
    /** A mistake's mark, such as an invalid field's line; words about it take Material's `error`. */
    val destructive: Color,
    /** Brain Power and nothing else. */
    val brain: Color,
    val brainText: Color,
    /** Never a dot: an amber dot is review and practice. */
    val warning: Color,
    val warningText: Color,
    /** On `inverseSurface`, whose light or dark is the other mode's. */
    val inverseWarningText: Color,
    val energy: Color,
    val selectedTint: Color,
    val kindReview: Color,
    val kindMock: Color,
    val kindConversation: Color,
    val kindMindMap: Color,
    val beltWhite: Color,
    val beltYellow: Color,
    val beltOrange: Color,
    val beltGreen: Color,
    val beltBlue: Color,
    val beltPurple: Color,
    val beltBrown: Color,
    val beltRed: Color,
    val beltGray: Color,
    val beltBlack: Color,
    val vizAccent: Color,
    val vizSecondary: Color,
    val vizHighlight: Color,
    /** Main's `-soft` fills of the three hues above: a band, a cell or a chip behind a chart's marks. */
    val vizAccentSoft: Color,
    val vizSecondarySoft: Color,
    val vizHighlightSoft: Color,
    /** Words in the three hues above, such as code's keywords, built-ins and literals: readable on any of the app's grounds. */
    val vizAccentText: Color,
    val vizSecondaryText: Color,
    val vizHighlightText: Color,
    /** A chart's fourth to sixth series, after the three above; nothing else. */
    val vizSeries4: Color,
    val vizSeries5: Color,
    val vizSeries6: Color,
    /** A map's ordered ranges, lowest to highest: lightness steps on the accent hue, so more always reads stronger. */
    val vizStep1: Color,
    val vizStep2: Color,
    val vizStep3: Color,
    val vizStep4: Color,
    val vizStep5: Color,
    /** Main's `--viz-grid`: a drawing's grids, axes and guide lines, never as strong as its shapes. */
    val vizGrid: Color,
    /** The update screen's blue field, the public site's own; nothing else in the app. */
    val poster: PosterColors,
    /** By subject key (a course category, or `general`); read through `Subject.colors`. */
    val subjects: Map<String, SubjectColors>,
)

/** A field's gradient, the words on it with their accent, and its button. */
@Immutable
data class PosterColors(
    val start: Color,
    val middle: Color,
    val end: Color,
    val text: Color,
    val accent: Color,
    val action: Color,
    val actionText: Color,
)

internal fun ZoonkPalette.zoonkColors(inverse: ZoonkPalette) =
    ZoonkColors(
        faint = faint,
        ground = ground,
        secondary = secondary,
        destructive = destructive,
        brain = brain,
        brainText = brainText,
        warning = warning,
        warningText = warningText,
        inverseWarningText = inverse.warningText,
        energy = energy,
        selectedTint = selectedTint,
        kindReview = kindReview,
        kindMock = kindMock,
        kindConversation = kindConversation,
        kindMindMap = kindMindMap,
        beltWhite = beltWhite,
        beltYellow = beltYellow,
        beltOrange = beltOrange,
        beltGreen = beltGreen,
        beltBlue = beltBlue,
        beltPurple = beltPurple,
        beltBrown = beltBrown,
        beltRed = beltRed,
        beltGray = beltGray,
        beltBlack = beltBlack,
        vizAccent = vizAccent,
        vizSecondary = vizSecondary,
        vizHighlight = vizHighlight,
        vizAccentSoft = vizAccentSoft,
        vizSecondarySoft = vizSecondarySoft,
        vizHighlightSoft = vizHighlightSoft,
        vizAccentText = vizAccentText,
        vizSecondaryText = vizSecondaryText,
        vizHighlightText = vizHighlightText,
        vizSeries4 = vizSeries4,
        vizSeries5 = vizSeries5,
        vizSeries6 = vizSeries6,
        vizStep1 = vizStep1,
        vizStep2 = vizStep2,
        vizStep3 = vizStep3,
        vizStep4 = vizStep4,
        vizStep5 = vizStep5,
        vizGrid = vizGrid,
        poster =
            PosterColors(
                start = posterStart,
                middle = posterMiddle,
                end = posterEnd,
                text = posterText,
                accent = posterAccent,
                action = posterAction,
                actionText = posterActionText,
            ),
        subjects = subjects,
    )

internal val LocalZoonkColors = staticCompositionLocalOf { LightPalette.zoonkColors(DarkPalette) }

val MaterialTheme.zoonk: ZoonkColors
    @Composable
    @ReadOnlyComposable
    get() = LocalZoonkColors.current

/** Material's disabled emphasis: words or marks that can't be used now, dimmed in their own color. */
fun Color.disabledEmphasis(): Color = copy(alpha = alpha * DISABLED_EMPHASIS)

private const val DISABLED_EMPHASIS = 0.38f
