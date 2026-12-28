package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos

enum class DrawingRun { Idle, Running, Done }

/** What a drawing shows: [place], waiting to be pressed, while its film [run]s, or as the film left it. */
@Immutable
data class DrawingShow(
    val place: Int,
    val run: DrawingRun = DrawingRun.Idle,
    /** How many times slower it goes. */
    val pace: Float = 1f,
    /** Goes up with each time its film starts, so the same film runs again. */
    val plays: Int = 0,
)

/** One change on the way: into [shapes], over [millis]. */
internal class DrawingStep(
    val shapes: List<DrawnShape>,
    val millis: Float,
    val steady: Boolean = false,
    val sound: DrawingSound? = null,
)

/** The shapes on screen, on their way from picture to picture. Read [shapes] while drawing, so a moving picture recomposes nothing. */
@Stable
internal class DrawingMotion(
    initial: List<DrawnShape>,
) {
    var shapes by mutableStateOf(initial)
        private set

    fun show(next: List<DrawnShape>) {
        shapes = next
    }

    suspend fun play(
        steps: List<DrawingStep>,
        from: List<DrawnShape>,
        onSound: (DrawingSound) -> Unit,
    ) {
        var was = from
        var began = withFrameNanos { it }
        steps.forEach { step ->
            step.sound?.let(onSound)
            val blend = PictureBlend(was, step.shapes)
            var progress = 0f
            while (progress < 1f) {
                val now = withFrameNanos { it }
                progress = ((now - began) / NANOS_IN_MILLI / step.millis).coerceIn(0f, 1f)
                shapes = blend.at(if (step.steady) progress else smooth(progress))
            }
            was = step.shapes
            began += (step.millis * NANOS_IN_MILLI).toLong()
        }
    }
}

private const val NANOS_IN_MILLI = 1_000_000f

/** Starts and ends slowly. */
internal fun smooth(progress: Float): Float =
    if (progress < 0.5f) 2 * progress * progress else 1 - (2 - 2 * progress) * (2 - 2 * progress) / 2

/** How long a picture takes to slide into another when no film says so. */
internal const val SLIDE_MILLIS = 320f

internal fun Drawing.steps(
    show: DrawingShow,
    dark: Boolean,
    isTouched: Boolean,
): List<DrawingStep> {
    val place = places[show.place]
    if (show.run == DrawingRun.Running && place.film.isNotEmpty()) {
        return place.film.map {
            DrawingStep(picture(it.picture.toInt(), dark, isTouched), it.millis * show.pace, it.steady == true, it.sound)
        }
    }
    return listOf(DrawingStep(picture(settled(show), dark, isTouched), SLIDE_MILLIS * show.pace))
}

/** What [show] shows, said only once nothing is left to play there: its words tell what comes out. */
fun Drawing.label(show: DrawingShow): String? = places[show.place].run { label.takeIf { film.isEmpty() || show.run == DrawingRun.Done } }

/** The picture it rests on: the film's last once it has run. */
internal fun Drawing.settled(show: DrawingShow): Int =
    if (show.run == DrawingRun.Done) ending(show.place) else places[show.place].picture.toInt()
