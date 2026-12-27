package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.model.ExploredActivity
import com.zoonk.api.models.DrawingMove
import com.zoonk.api.models.DrawnBoard
import com.zoonk.api.models.DrawnExplanation
import com.zoonk.api.models.DrawnExplanationStill
import com.zoonk.api.models.DrawnExplanationTool
import com.zoonk.api.models.DrawnExplanationTry
import com.zoonk.api.models.DrawnExplanationTryOther
import com.zoonk.api.models.DrawnExplanationWatch
import com.zoonk.api.models.DrawnOpening
import com.zoonk.api.models.LessonIcon
import java.util.UUID

typealias DrawnAnswer = DrawnExplanationTryOther

/** An icon with the words it stands for; the icon is null while it isn't drawn, which leaves its room empty. */
@Immutable
data class NamedIcon(
    val icon: LessonIcon?,
    val name: String,
    val does: String? = null,
)

/** The first screen's icons, over the [title] of the lesson. */
@Immutable
data class DrawnTitle(
    val title: String,
    val pictures: List<NamedIcon>,
)

/** How an explanation is drawn and played. */
@Immutable
sealed interface DrawnScreen {
    data class Uses(
        val text: String,
        val rows: List<NamedIcon>,
    ) : DrawnScreen

    data class Still(
        val drawing: Drawing,
        val content: DrawnExplanationStill,
    ) : DrawnScreen

    /** A real tool at work: it does its thing by itself, once, and only then says why. */
    data class Tool(
        val content: DrawnExplanationTool,
        val tool: ExploredActivity,
    ) : DrawnScreen

    /** Something happens on it, which the lesson waits for. */
    sealed interface Played : DrawnScreen {
        val drawing: Drawing

        /** Where the drawing is before anything is done. */
        val start: Int

        /** Where it ends once it's done, for one played where this device didn't see it. */
        val donePlace: Int

        /** The button that makes it happen. */
        val press: String

        /** Whether being tried or watched at [place] finishes it. */
        fun isDoneAt(place: Int): Boolean
    }

    data class Watch(
        override val drawing: Drawing,
        val content: DrawnExplanationWatch,
    ) : Played {
        override val start get() = content.start.toInt()
        override val press get() = content.press
        val place get() = content.place.toInt()
        override val donePlace get() = place

        override fun isDoneAt(place: Int) = place == this.place
    }

    data class Try(
        override val drawing: Drawing,
        val content: DrawnExplanationTry,
    ) : Played {
        override val start get() = content.start.toInt()
        override val press get() = content.press
        override val donePlace get() =
            if (isDoneAt(start)) {
                start
            } else {
                content.works.places
                    .first()
                    .toInt()
            }

        /** What a finger can do at [place]; on a surprise the move is already made, so there's only the button. */
        fun movesAt(place: Int): List<DrawingMove> =
            if (content.surprise == true) {
                emptyList()
            } else {
                drawing.places[place].moves.filter { it.id in (content.moves ?: return@filter true) }
            }

        override fun isDoneAt(place: Int) = place.toLong() in content.works.places

        /** What it says at [place]; null where the lesson has nothing to say. */
        fun answerAt(place: Int): DrawnAnswer? {
            val at = place.toLong()
            if (at in content.works.places) return DrawnAnswer(content.works.line, content.works.word)
            return content.misses.firstOrNull { at in it.places }?.let { DrawnAnswer(it.line, it.word) } ?: content.other
        }
    }
}

/** A board whose groups are the lesson's own endings, each a part of its drawing. */
@Immutable
data class DrawnEndings(
    val drawing: Drawing,
    val content: DrawnBoard,
)

private fun Drawing?.named(id: UUID): Drawing? = this?.takeIf { it.id == id }

/**
 * Null for a kind of screen this build can't play, whose own words then show as any explanation's do. [icons] are the lesson's, and
 * [tool] the one the screen shows at work.
 */
fun DrawnExplanation.toScreen(
    drawing: Drawing?,
    icons: Map<String, LessonIcon?> = drawing?.icons.orEmpty(),
    tool: ExploredActivity? = null,
): DrawnScreen? =
    when (this) {
        is DrawnExplanation.DrawnExplanationStillValue -> {
            drawing.named(value.drawing)?.let { DrawnScreen.Still(it, value) }
        }

        is DrawnExplanation.DrawnExplanationWatchValue -> {
            drawing.named(value.drawing)?.let { DrawnScreen.Watch(it, value) }
        }

        is DrawnExplanation.DrawnExplanationTryValue -> {
            drawing.named(value.drawing)?.let { DrawnScreen.Try(it, value) }
        }

        is DrawnExplanation.DrawnExplanationUsesValue -> {
            DrawnScreen.Uses(value.text, value.rows.map { NamedIcon(icons[it.icon], it.name, it.does) })
        }

        is DrawnExplanation.DrawnExplanationToolValue -> {
            tool?.let { DrawnScreen.Tool(value, it) }
        }

        is DrawnExplanation.DrawnExplanationUnknownValue -> {
            null
        }
    }

fun DrawnOpening.toTitle(
    title: String,
    icons: Map<String, LessonIcon?>,
): DrawnTitle? =
    takeIf { kind == DrawnOpening.Kind.PICTURES }?.let {
        DrawnTitle(title, pictures.map { NamedIcon(icons[it.icon], it.label) })
    }

fun DrawnBoard.toEndings(drawing: Drawing?): DrawnEndings? =
    takeIf { kind == DrawnBoard.Kind.ENDINGS }?.let { drawing.named(this.drawing)?.let { DrawnEndings(it, this) } }
