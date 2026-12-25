package com.zoonk.android.ui.components

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import com.zoonk.android.designsystem.BuildConfig

/**
 * What an element of a shared piece is, for the render tests' layout capture: the parts and pieces of
 * the alignment report every platform writes. Only debug builds mark parts.
 */
data class LayoutPart(
    val piece: String,
    val part: Part,
    /** An action's look: [Variant]. */
    val variant: Variant? = null,
    /** On a group: the space its layout puts between its rows. */
    val gap: Dp? = null,
    /** On a row: how far its content ends before its own end edge. */
    val endInset: Dp? = null,
) {
    enum class Part(
        val id: String,
    ) {
        Group("group"),
        Row("row"),
        Mark("mark"),
        Lead("lead"),
        Label("label"),
        Note("note"),
        Value("value"),
        End("end"),
        Action("action"),
    }

    enum class Variant(
        val id: String,
    ) {
        Filled("filled"),
        Outline("outline"),
        Secondary("secondary"),
        Ghost("ghost"),
        Destructive("destructive"),
    }

    /** The pieces' names, the same on the web and Apple. */
    companion object Pieces {
        const val LIST = "list-group"
        const val CHOICES = "choice-list"
        const val NAVIGATION = "sidebar"
        const val WAIT = "wait-content"
        const val GENERATION_WAIT = "generation-wait"
        const val ACTIONS = "action"
    }
}

val LayoutPartKey = SemanticsPropertyKey<LayoutPart>("ZoonkLayoutPart") { parent, _ -> parent }

val LayoutTargetKey = SemanticsPropertyKey<String>("ZoonkLayoutTarget")

fun Modifier.layoutTarget(target: String): Modifier = if (BuildConfig.DEBUG) semantics { this[LayoutTargetKey] = target } else this

fun Modifier.layoutPart(
    piece: String,
    part: LayoutPart.Part,
    variant: LayoutPart.Variant? = null,
    gap: Dp? = null,
    endInset: Dp? = null,
): Modifier =
    // A constant in a release build, so R8 drops the marker and a learner's app never builds one.
    if (BuildConfig.DEBUG) semantics { this[LayoutPartKey] = LayoutPart(piece, part, variant, gap, endInset) } else this

/**
 * A row and the rows it opens under it (a path's stage over its chapters): the first row inside reaches to this one's end, as
 * main's path row holds its open chapters, so its neighbor is the next row. What it opens is a group of its own.
 */
val LayoutHoldsKey = SemanticsPropertyKey<Unit>("ZoonkLayoutHolds")

fun Modifier.layoutHolds(): Modifier = if (BuildConfig.DEBUG) semantics { this[LayoutHoldsKey] = Unit } else this

/**
 * A drawing with no words (a progress bar), so the capture reads it by its ink. Put it before a
 * `clearAndSetSemantics`, which clears what follows it.
 */
val LayoutNoWordsKey = SemanticsPropertyKey<Boolean>("ZoonkLayoutNoWords")

fun Modifier.layoutNoWords(): Modifier = if (BuildConfig.DEBUG) semantics { this[LayoutNoWordsKey] = true } else this

/** The margin a page keeps its words from each side of its room (`pageMargin`): the capture's column for the page's text. */
val LayoutPageMarginKey = SemanticsPropertyKey<Dp>("ZoonkLayoutPageMargin") { parent, _ -> parent }

fun Modifier.layoutPageMargin(margin: Dp): Modifier = if (BuildConfig.DEBUG) semantics { this[LayoutPageMarginKey] = margin } else this

/** A centered stage, whose lines center when they wrap. */
val LayoutStageKey = SemanticsPropertyKey<Unit>("ZoonkLayoutStage") { parent, _ -> parent }

fun Modifier.layoutStage(): Modifier = if (BuildConfig.DEBUG) semantics { this[LayoutStageKey] = Unit } else this

/** The app's frame (its navigation around the routes), so a capture says whether it drew the screen as the app shows it. */
val LayoutAppFrameKey = SemanticsPropertyKey<Unit>("ZoonkLayoutAppFrame")

fun Modifier.layoutAppFrame(): Modifier = if (BuildConfig.DEBUG) semantics { this[LayoutAppFrameKey] = Unit } else this

val ReservedRoomKey = SemanticsPropertyKey<Unit>("ZoonkReservedRoom") { parent, _ -> parent }

/**
 * Holds a piece's room without drawing or saying it. It draws nothing rather than drawing at zero alpha: a zero-alpha layer
 * loses the piece's baseline, so a row aligned by baseline would shift when a piece starts holding its room.
 */
fun Modifier.reservesRoom(): Modifier =
    drawWithContent {}.clearAndSetSemantics {
        if (BuildConfig.DEBUG) this[ReservedRoomKey] = Unit
    }

/**
 * What a correction that wraps under the learner's struck answer adds to its row: the gap and the line it takes, in dp, or 0
 * while both share a line. Read by the board sweeps, which let a checked row grow by that and no more. Put it before a
 * `clearAndSetSemantics`, which clears what follows it.
 */
val WrappedLineKey = SemanticsPropertyKey<() -> Float>("ZoonkWrappedLine") { parent, _ -> parent }

fun Modifier.wrappedLine(added: () -> Float): Modifier = if (BuildConfig.DEBUG) semantics { this[WrappedLineKey] = added } else this

/** How many descriptions a row drew: the row's own presence decision, read by the layout capture. */
val DrawnDescriptionsKey = SemanticsPropertyKey<() -> Int>("ZoonkDrawnDescriptions") { parent, _ -> parent }

internal fun Modifier.drawnDescriptions(count: () -> Int): Modifier =
    if (BuildConfig.DEBUG) semantics { this[DrawnDescriptionsKey] = count } else this

/** The kit owns the continuation fade; the capture must not mistake any horizontal scroller for it. */
val LayoutScrollSignKey = SemanticsPropertyKey<Boolean>("ZoonkLayoutScrollSign")

internal fun Modifier.layoutScrollSign(): Modifier = if (BuildConfig.DEBUG) semantics { this[LayoutScrollSignKey] = true } else this
