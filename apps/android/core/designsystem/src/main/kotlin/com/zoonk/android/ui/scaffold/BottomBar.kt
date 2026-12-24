package com.zoonk.android.ui.scaffold

import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.gestures.ScrollableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.calculateEndPadding
import androidx.compose.foundation.layout.calculateStartPadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.DividerDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import com.zoonk.android.app.LocalSnackbarAnchors
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.LocalButtonSize
import com.zoonk.android.ui.components.barColor
import com.zoonk.android.ui.components.fadingVerticalScroll
import com.zoonk.android.ui.components.isWideBar
import com.zoonk.android.ui.components.markColor
import com.zoonk.android.ui.components.windowHeight
import com.zoonk.android.ui.theme.ZoonkMotion

/**
 * Main's `BottomBar`: the one home of a screen's main action, pinned to the bottom, over a hairline only while the page goes on under it ([BarEdge]). It
 * keeps its margin ([columnMargin], the page's by default) at the sides of its buttons and over and under them
 * alike, one number on purpose so a button alone in its corner sits even, clear of the system bars and the keyboard, with its lines 8dp apart and its buttons [ButtonSize.Large]; [columnWidth] keeps them
 * under a page's column, which a page whose column starts at its pane's edge or keeps another side margin says
 * with [columnAtStart] and [columnMargin], so the buttons end where the column does. A [note] (an error, a status) is the bar's top:
 * the hairline moves above it, the bar's surface behind it and its words in the buttons' column, as far from the hairline as the
 * buttons are from it; on a wide layout it ends on the bar's end edge, over the main action ([LocalBarNoteAtEnd]). It draws over the page rather than pushing the bar's buttons up, so they never move; [noteRoom] tells the page
 * how tall it is, for its scrolling content to end clear of it. A note taller than the room between the page's content ([barNoteViewport]) and the bar goes into the
 * page's scroll instead ([BarNoteInPage]), where it can be read whole. Its slot stays in place as a polite live region, so a new note
 * is read out. The window's snackbars show above it. Across an unfolded book's fold,
 * or a spread's split on a wide window ([screenSplit]), it sits on the page after it, off the fold.
 */
@Composable
fun BottomBar(
    modifier: Modifier = Modifier,
    note: (@Composable () -> Unit)? = null,
    columnWidth: Dp = Dp.Unspecified,
    bandColumnWidth: Dp = columnWidth,
    columnAtStart: Boolean = false,
    columnMargin: Dp = pageMargin(),
    noteRoom: BarNoteRoom? = null,
    band: (@Composable () -> Unit)? = null,
    tone: FeedbackTone? = null,
    arrives: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val slotted = LocalBarBandSlot.current?.band?.takeIf { band == null }
    val shownBand = band ?: slotted?.content
    val shownTone = tone ?: slotted?.tone
    val shownArrives = arrives || slotted?.arrives == true
    val anchors = LocalSnackbarAnchors.current
    val key = remember { Any() }
    var span by remember { mutableStateOf<PageSpan?>(null) }
    var barTop by remember { mutableFloatStateOf(Float.NaN) }
    val room = noteRoom ?: remember { BarNoteRoom() }
    val noteAtEnd = isWideBar()
    val edge = LocalBarEdge.current

    DisposableEffect(anchors) { onDispose { anchors.remove(key) } }
    SideEffect { room.show(note) }
    FollowNoteIntoPage(room)

    Box(
        modifier
            .onGloballyPositioned {
                barTop = it.positionInRoot().y
                anchors.set(key, barTop)
            }.onPageSpan { span = it },
    ) {
        BoxWithConstraints {
            val foldEnd = screenSplit(maxWidth, span)?.end ?: 0.dp

            // Placed before the bar, so Tab reaches the note's action before the buttons under it, as on the web, and drawn over the
            // bar's hairline.
            Box(
                Modifier
                    .aboveBar(room, overlap = if (shownTone == null) (columnMargin - BAR_NOTE_GAP).coerceAtLeast(0.dp) else 0.dp) { barTop }
                    .zIndex(1f)
                    .fillMaxWidth()
                    .semantics { liveRegion = LiveRegionMode.Polite },
            ) {
                note?.takeUnless { room.inPage }?.let {
                    Surface(Modifier.fillMaxWidth()) {
                        Column {
                            BarHairline(edge)
                            BarRow(
                                insets = WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal),
                                foldEnd = foldEnd,
                                columnWidth = columnWidth,
                                columnAtStart = columnAtStart,
                                // Over a verdict's band, the same room under it as above, clear of the verdict's line.
                                padding =
                                    PaddingValues(
                                        start = columnMargin,
                                        top = columnMargin,
                                        end = columnMargin,
                                        bottom = if (shownTone == null) 0.dp else columnMargin,
                                    ),
                                alignment = if (noteAtEnd) Alignment.End else Alignment.Start,
                            ) { CompositionLocalProvider(LocalBarNoteAtEnd provides noteAtEnd) { it() } }
                        }
                    }
                }
            }
            Surface(color = shownTone?.barColor() ?: MaterialTheme.colorScheme.surface) {
                Column {
                    if (shownTone == null) {
                        BarHairline(edge)
                    } else {
                        HorizontalDivider(thickness = TONE_LINE, color = shownTone.markColor())
                    }
                    BarBand(shownBand, shownArrives, bandColumnWidth, columnAtStart, columnMargin, foldEnd)
                    CompositionLocalProvider(LocalButtonSize provides ButtonSize.Large, LocalBarRoom provides columnMargin) {
                        BarRow(
                            insets =
                                WindowInsets.safeDrawing
                                    .only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal)
                                    .union(WindowInsets.ime),
                            foldEnd = foldEnd,
                            columnWidth = columnWidth,
                            columnAtStart = columnAtStart,
                            padding = PaddingValues(columnMargin),
                            content = content,
                        )
                    }
                }
            }
        }
    }
}

/**
 * The bar's hairline, drawn only while the page goes on under it ([BarEdge]), as main's is: a page that ends above the bar leaves
 * it on the page's own surface. It keeps its room either way, so the bar never moves.
 */
@Composable
private fun BarHairline(edge: BarEdge?) {
    val color = DividerDefaults.color
    Box(
        Modifier
            .fillMaxWidth()
            .height(DividerDefaults.Thickness)
            .drawBehind { if (edge?.hasMoreBelow == true) drawRect(color) },
    )
}

/**
 * Whether the page goes on under its [BottomBar], which draws its hairline only then. The page's own scroll reports it
 * ([rememberBarScrollState], [TrackBarEdge]) to the edge its scaffold provides ([LocalBarEdge]); a page that doesn't scroll
 * reports nothing and leaves the bar without a line.
 */
@Stable
class BarEdge {
    private val scrolls = mutableStateListOf<ScrollableState>()

    // A scroll state no scroller has measured yet (a page not shown) reads as endless, so only measured ones count.
    val hasMoreBelow: Boolean get() = scrolls.any { it.canScrollForward && (it as? ScrollState)?.maxValue != Int.MAX_VALUE }

    internal fun add(scroll: ScrollableState) {
        scrolls += scroll
    }

    internal fun remove(scroll: ScrollableState) {
        scrolls -= scroll
    }
}

/** The [BarEdge] of the screen, or of the pane, around a page and its [BottomBar]. */
val LocalBarEdge = staticCompositionLocalOf<BarEdge?> { null }

/**
 * A new [BarEdge]: around each screen the app shows, so a page's scroll and its bar meet wherever the screen keeps them, and
 * around a side pane whose own bar only its own scroll tells.
 */
@Composable
fun ProvideBarEdge(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalBarEdge provides remember { BarEdge() }, content = content)
}

/** The page's own scroll, which tells its [BottomBar] whether the page goes on under it. A sheet's or a side pane's keeps [rememberScrollState]. */
@Composable
fun rememberBarScrollState(): ScrollState = rememberScrollState().also { TrackBarEdge(it) }

/** Tells the page's [BottomBar] whether [scroll], the page's own (a lazy list's, say), goes on under it. */
@Composable
fun TrackBarEdge(scroll: ScrollableState) {
    val edge = LocalBarEdge.current ?: return
    DisposableEffect(edge, scroll) {
        edge.add(scroll)
        onDispose { edge.remove(scroll) }
    }
}

/** The room over a [BottomBar]'s buttons, which a quiet action alone on their first line takes back ([QuietAction]). */
val LocalBarRoom = staticCompositionLocalOf { 0.dp }

/**
 * Main's band: after a check the bar grows upward by what [band] holds (the verdict), in the task's column so it starts on the
 * question's edge, and the buttons under it stay where they were. [arrives] plays the rise for a verdict a press just earned,
 * uncovering words and controls that already sit at their final place, so a press on one is never lost to it moving; a verdict
 * shown again is still. It's read out once, whole, as it comes, and never takes more than half the window: past that its
 * words scroll inside the bar, over its [BarBandFoot], which stays in reach.
 */
@Composable
private fun BarBand(
    band: (@Composable () -> Unit)?,
    arrives: Boolean,
    columnWidth: Dp,
    columnAtStart: Boolean,
    columnMargin: Dp,
    foldEnd: Dp,
) {
    val half = windowHeight() * BAND_SHARE
    val foot = remember { BandFootSlot() }
    Box(
        Modifier
            .fillMaxWidth()
            .then(
                if (arrives) {
                    Modifier.animateContentSize(
                        animationSpec = tween(ZoonkMotion.BASE_MILLIS, easing = ZoonkMotion.EaseOut),
                        alignment = Alignment.BottomStart,
                    )
                } else {
                    Modifier
                },
            )
            .semantics { liveRegion = LiveRegionMode.Polite },
    ) {
        if (band != null) {
            BarRow(
                insets = WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal),
                foldEnd = foldEnd,
                columnWidth = columnWidth,
                columnAtStart = columnAtStart,
                padding = PaddingValues(start = columnMargin, top = columnMargin, end = columnMargin),
            ) {
                CompositionLocalProvider(LocalBandFoot provides foot) {
                    Column(Modifier.heightIn(max = half)) {
                        Box(Modifier.weight(1f, fill = false).fadingVerticalScroll(rememberScrollState())) { band() }
                        foot.content?.let { Box(Modifier.padding(top = BAND_FOOT_GAP)) { it() } }
                    }
                }
            }
        }
    }
}

@Stable
private class BandFootSlot {
    var content by mutableStateOf<(@Composable () -> Unit)?>(null)
}

private val LocalBandFoot = staticCompositionLocalOf<BandFootSlot?> { null }

/**
 * A band's button its words ask for, on its own line under them: in a [BottomBar]'s band it stays in reach while the words
 * scroll. Outside a bar it draws in place.
 */
@Composable
fun BarBandFoot(content: @Composable () -> Unit) {
    val slot = LocalBandFoot.current
    if (slot == null) {
        Box(Modifier.padding(top = BAND_FOOT_GAP)) { content() }
        return
    }
    val latest = rememberUpdatedState(content)
    val foot = remember { @Composable { latest.value() } }
    DisposableEffect(slot, foot) {
        slot.content = foot
        onDispose { if (slot.content === foot) slot.content = null }
    }
}

private val BAND_FOOT_GAP = 12.dp

/** What a [BottomBarBand] put in its screen's bar. */
@Immutable
internal data class SlottedBand(
    val tone: FeedbackTone?,
    val arrives: Boolean,
    val content: @Composable () -> Unit,
)

/** Where a screen's [BottomBarBand] waits for its [BottomBar], which may be drawn by a host the screen doesn't know. */
@Stable
class BarBandSlot {
    internal var band by mutableStateOf<SlottedBand?>(null)
    val hasBand get() = band != null
}

val LocalBarBandSlot = staticCompositionLocalOf<BarBandSlot?> { null }

/** Main's `BottomBarBandSlot`: around a screen and its bar, so a [BottomBarBand] drawn in the screen shows in its bar. */
@Composable
fun BottomBarBandSlot(content: @Composable () -> Unit) {
    val slot = remember { BarBandSlot() }
    CompositionLocalProvider(LocalBarBandSlot provides slot, content = content)
}

/**
 * Main's `BottomBarBand`: a verdict drawn where the answer is checked (a wait's guess, a review's take), shown in the band of
 * the screen's [BottomBar] in its [tone] until it leaves the composition. Outside a [BottomBarBandSlot] it draws in place.
 */
@Composable
fun BottomBarBand(
    tone: FeedbackTone?,
    arrives: Boolean,
    content: @Composable () -> Unit,
) {
    val slot = LocalBarBandSlot.current
    if (slot == null) {
        content()
        return
    }
    val latest = rememberUpdatedState(content)
    val band = remember(tone, arrives) { SlottedBand(tone, arrives) { latest.value() } }
    DisposableEffect(slot, band) {
        slot.band = band
        onDispose { if (slot.band === band) slot.band = null }
    }
}

@Composable
private fun BarRow(
    insets: WindowInsets,
    foldEnd: Dp,
    columnWidth: Dp,
    columnAtStart: Boolean,
    padding: PaddingValues,
    alignment: Alignment.Horizontal = Alignment.Start,
    content: @Composable ColumnScope.() -> Unit,
) {
    Box(
        Modifier
            .fillMaxWidth()
            .windowInsetsPadding(insets)
            .padding(start = foldEnd),
        contentAlignment = if (columnAtStart) Alignment.TopStart else Alignment.TopCenter,
    ) {
        Column(
            Modifier.widthIn(max = columnWidth).fillMaxWidth().padding(padding),
            verticalArrangement = Arrangement.spacedBy(BAR_GAP),
            horizontalAlignment = alignment,
            content = content,
        )
    }
}

/**
 * Where a page and its [BottomBar] meet over the bar's note: the room the page keeps clear at its scrolling content's end while the
 * note draws over it ([height]), and the note itself once it's too tall for that and the page holds it. A page that scrolls in a
 * lazy [list] passes it, so the list is scrolled to the note it takes.
 */
@Stable
class BarNoteRoom(
    internal val list: LazyListState? = null,
) {
    var height by mutableStateOf(0.dp)
        internal set

    /** The top of the page's scrolling content in the window, from [barNoteViewport]; unknown, the note always draws over the page. */
    internal var top by mutableFloatStateOf(Float.NaN)

    /** The shown note went into the page's scroll; it stays there until it's gone, so it never flips back and forth at the edge. */
    internal var inPage by mutableStateOf(false)

    private var note by mutableStateOf<(@Composable () -> Unit)?>(null)

    internal val pageNote get() = note.takeIf { inPage }

    internal fun show(next: (@Composable () -> Unit)?) {
        note = next
        if (next == null) inPage = false
    }
}

@Composable
fun rememberBarNoteRoom(list: LazyListState? = null): BarNoteRoom = remember(list) { BarNoteRoom(list) }

/** The [BarNoteRoom] of the [TaskScaffold] around this content, for the content's own scroll to mark and hold its note. */
val LocalBarNoteRoom = compositionLocalOf<BarNoteRoom?> { null }

/** Marks the page's scrolling viewport for its bar's note: the note draws over the page only in the room between its top and the bar. */
fun Modifier.barNoteViewport(room: BarNoteRoom?): Modifier = onGloballyPositioned { room?.top = it.positionInRoot().y }

/** At the end of the page's scrolling content: the bar's note when it's too tall to draw over the page, scrolled into view as it comes. */
@Composable
fun BarNoteInPage(
    room: BarNoteRoom?,
    modifier: Modifier = Modifier,
) {
    val note = room?.pageNote ?: return
    val requester = remember { BringIntoViewRequester() }
    LaunchedEffect(requester) {
        withFrameNanos {}
        requester.bringIntoView()
    }
    Box(modifier.fillMaxWidth().bringIntoViewRequester(requester).semantics { liveRegion = LiveRegionMode.Polite }) { note() }
}

/** [BarNoteInPage] as a lazy page's last item. */
fun LazyListScope.barNoteInPage(
    room: BarNoteRoom,
    modifier: Modifier = Modifier,
) {
    if (room.pageNote != null) item(key = BAR_NOTE_KEY) { BarNoteInPage(room, modifier) }
}

/** A lazy page composes only what's in view, so its list is scrolled to the end, where the note it takes is. */
@Composable
private fun FollowNoteIntoPage(room: BarNoteRoom) {
    val list = room.list ?: return
    val inPage = room.inPage
    LaunchedEffect(list, inPage) {
        if (!inPage) return@LaunchedEffect
        withFrameNanos {}
        list.animateScrollToItem(list.layoutInfo.totalItemsCount - 1)
    }
}

/** [this] with [extra] more at its bottom, such as a [BarNoteRoom]'s height for a scaffold's content. */
@Composable
fun PaddingValues.plusBottom(extra: Dp): PaddingValues {
    val direction = LocalLayoutDirection.current
    return PaddingValues(
        start = calculateStartPadding(direction),
        top = calculateTopPadding(),
        end = calculateEndPadding(direction),
        bottom = calculateBottomPadding() + extra,
    )
}

/**
 * Laid out with no height of its own and drawn just above its parent's top ([barTop]), over the bar's hairline so the note's own is
 * the bar's only one, and what it holds never moves the bar; its last [overlap] covers the bar's room above its buttons. It draws only when it fits between the page's content top and the bar;
 * otherwise it sends the note into the page's scroll.
 */
private fun Modifier.aboveBar(
    room: BarNoteRoom,
    overlap: Dp,
    barTop: () -> Float,
): Modifier =
    layout { measurable, constraints ->
        val placeable = measurable.measure(constraints.copy(minHeight = 0))
        val above = (placeable.height - DividerDefaults.Thickness.roundToPx() - overlap.roundToPx()).coerceAtLeast(0)
        val bar = barTop()
        val fits = room.top.isNaN() || above <= bar - room.top
        // Until the bar has its place, nothing draws and nothing is decided.
        if (above > 0 && !bar.isNaN() && !fits) room.inPage = true
        val shown = above.takeIf { fits && !bar.isNaN() } ?: 0
        room.height = shown.toDp()
        layout(placeable.width, 0) { if (shown > 0) placeable.place(0, -above) }
    }

private const val BAR_NOTE_KEY = "bar-note"

/**
 * True inside a [BottomBar]'s note on a wide layout, where the note ends on the bar's end edge over its main action (main's
 * `lg:text-end`): a note's words end there too.
 */
val LocalBarNoteAtEnd = compositionLocalOf { false }

/** How a [BottomBar] note's lines align: on the bar's end edge where the note sits there ([LocalBarNoteAtEnd]). */
@Composable
fun barNoteTextAlign(): TextAlign = if (LocalBarNoteAtEnd.current) TextAlign.End else TextAlign.Start

/** Where a [BottomBar] note's parts sit across its width: on the bar's end edge where the note sits there ([LocalBarNoteAtEnd]). */
@Composable
fun barNoteAlignment(): Alignment.Horizontal = if (LocalBarNoteAtEnd.current) Alignment.End else Alignment.Start

/**
 * From a [BottomBar] note to the buttons under it, the same on every screen and width: a bar whose margin is wider draws the note
 * over the extra room above its buttons.
 */
private val BAR_NOTE_GAP = 16.dp

private val TONE_LINE = 3.dp

/** What the bar's band may take of the window's height, so the bar is never more than half a phone with its buttons. */
private const val BAND_SHARE = 0.4f

/** Main's gap between a bar's buttons. */
val BAR_GAP = 8.dp

/** A [BottomBar] note for what its last tap couldn't do, such as a failed save: read out as the note's slot appears. */
@Composable
fun BarError(message: String) {
    Text(
        text = message,
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
        textAlign = barNoteTextAlign(),
    )
}
