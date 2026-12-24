package com.zoonk.android.ui.scaffold

import androidx.compose.material3.adaptive.allVerticalHingeBounds
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.window.core.layout.WindowSizeClass

/**
 * A screen that shows as two pages: across an unfolded book's fold, and down the middle of a window
 * Material calls expanded (840dp and wider) that's wider than it's tall. In portrait the turn fits
 * under the question, and two halves would leave the bottom of both blank. A tall window, such as a
 * tablet in landscape, also needs something that [fillsPage] beside the turn (a passage, a picture, a
 * chart): a title alone would face its answers across an empty half. It decides once for the whole
 * screen, so its frame, top bar, docked action bar, snackbars, sheets and pages ([spreadFold]) agree
 * on every frame. A short phone can split for [hasPassage]. Otherwise narrower windows stay one column, as does text too
 * large for two pages, except while the screen shows its [result] ([ResultPages]): the fold sets each
 * page's width, so a result keeps its two pages there at any text size. Dialogs keep to the fold alone
 * ([pageFold]): off a fold they stay centered. While the screen shows one column of its own, such as a
 * gate, it passes [spreads] false: then only a fold splits it, so its bars and title stay over that column.
 * A [singlePage] question keeps its whole frame on one page even at a fold.
 */
@Composable
fun SpreadScreen(
    result: Boolean = false,
    spreads: Boolean = true,
    singlePage: Boolean = false,
    hasPassage: Boolean = false,
    fillsPage: Boolean = false,
    content: @Composable () -> Unit,
) {
    CompositionLocalProvider(
        LocalSpread provides
            spread(
                acrossWindow = spreads && (fillsPage || isShortWindow()),
                result = result,
                singlePage = singlePage,
                hasPassage = hasPassage,
            ),
        content = content,
    )
}

/**
 * A result outside a [SpreadScreen] (a run's, a summary): as a spread does, it decides
 * once for the screen where its pages ([ResultPages]) and bars meet, which is only across an unfolded
 * book's fold, at any text size there. Elsewhere it's one column.
 */
@Composable
fun ResultScreen(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalSpread provides spread(acrossWindow = false, result = true), content = content)
}

/** Whether the [SpreadScreen] around this shows its two pages, for what's decided beside them, such as an action bar. */
@Composable
fun spreadShows(): Boolean = LocalSpread.current?.shows == true

/**
 * Whether this sits on a book's page: anywhere in a window an unfolded book's fold crosses, or on a
 * [SpreadScreen]'s page while it shows two. A book's page is about a phone wide, so what follows
 * main's breakpoints there lays out as on a phone.
 */
@Composable
fun isOnBookPage(): Boolean = windowAdaptiveInfo().windowPosture.allVerticalHingeBounds.isNotEmpty() || spreadShows()

/** Main's `sm` and `md`: a medium or wider window, except on a book's page ([isOnBookPage]), which lays out as on a phone. */
@Composable
fun isMediumLayout(): Boolean =
    windowAdaptiveInfo().windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_MEDIUM_LOWER_BOUND) && !isOnBookPage()

/**
 * Where a page [width] wide splits, for what keeps off the split (a bar, a snackbar, a sheet): inside
 * a [SpreadScreen] where it splits, elsewhere at an unfolded book's fold ([pageFold]).
 */
@Composable
fun screenSplit(
    width: Dp,
    span: PageSpan? = null,
): PageFold? {
    val spread = LocalSpread.current ?: return pageFold(width, span)
    return spread.split?.let { foldAt(listOf(it), width, span) }
}

/** Where the screen's pages meet ([split], or none), and whether they show. */
@Immutable
internal data class Spread(
    val split: Rect?,
    val shows: Boolean,
    val passage: Boolean = false,
)

@Composable
fun passageBeside(): Boolean = LocalSpread.current?.passage == true

/** A window with no height to spare, such as a phone in landscape. */
@Composable
private fun isShortWindow(): Boolean =
    with(LocalDensity.current) {
        LocalWindowInfo.current.containerSize.height
            .toDp() < 480.dp
    }

@Composable
fun passageFitsBeside(): Boolean {
    val window = LocalWindowInfo.current.containerSize
    return with(LocalDensity.current) {
        isShortWindow() && window.width.toDp() >= maxOf(560.dp, MINIMUM_PANE * 2 * fontScale) &&
            windowAdaptiveInfo().windowPosture.allVerticalHingeBounds.isEmpty()
    }
}

/**
 * Whether a question outside a [SpreadScreen], such as the setup's tests, puts what it has the learner read beside its
 * answer without a fold, where a [SpreadScreen] would.
 */
@Composable
fun readingBeside(
    hasPassage: Boolean,
    fillsPage: Boolean,
): Boolean {
    val splits = if (isShortWindow()) hasPassage && passageFitsBeside() else fillsPage
    return windowAdaptiveInfo().windowPosture.allVerticalHingeBounds.isEmpty() &&
        spread(acrossWindow = splits, result = false, hasPassage = hasPassage).shows
}

internal val LocalSpread = compositionLocalOf<Spread?> { null }

@Composable
private fun spread(
    acrossWindow: Boolean,
    result: Boolean,
    singlePage: Boolean = false,
    hasPassage: Boolean = false,
): Spread {
    val info = windowAdaptiveInfo()
    val density = LocalDensity.current
    val window = LocalWindowInfo.current.containerSize
    val hinge = info.windowPosture.allVerticalHingeBounds.firstOrNull()
    if (singlePage) return Spread(split = hinge, shows = false)
    val passage = hasPassage && acrossWindow && passageFitsBeside()
    val middle =
        Rect(window.width / 2f, 0f, window.width / 2f, window.height.toFloat())
            .takeIf {
                passage ||
                    (
                        acrossWindow &&
                            window.width > window.height &&
                            info.windowSizeClass.isWidthAtLeastBreakpoint(WindowSizeClass.WIDTH_DP_EXPANDED_LOWER_BOUND)
                    )
            }
    val pages = hinge ?: middle
    val textScale = if (result && hinge != null) 1f else density.fontScale.coerceAtLeast(1f)
    val shows = pages != null && with(density) { minOf(pages.left, window.width - pages.right).toDp() } >= MINIMUM_PANE * textScale

    // A fold stays where bars keep off even when the text is too large for two pages; a window's middle is only a split
    // while the pages show.
    return Spread(split = hinge ?: middle?.takeIf { shows }, shows = shows, passage = passage && shows)
}
