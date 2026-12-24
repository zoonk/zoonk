package com.zoonk.schools.ui

import android.os.SystemClock
import androidx.camera.core.ImageProxy
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.zoonk.schools.R
import com.zoonk.schools.paper.GrayImage
import com.zoonk.schools.paper.SeenCard
import com.zoonk.schools.paper.TrackedCard
import com.zoonk.schools.paper.readCards
import com.zoonk.schools.paper.trackCards

/** Somebody whose card may be in the room. */
data class CardHolder(
    val enrollmentId: String,
    val name: String,
)

private class Reading(
    val cards: List<SeenCard>,
    val size: Size,
)

/**
 * The phone's camera over a class holding up its cards. [holders] are by the number on their card, and one that isn't in it isn't drawn
 * or counted. [onRead] gets each card that held still, as the choice on its upper side, counted from 0. An outline turns blue once its
 * card is in [read], whatever it says. A new [round] forgets every card, so an arm still up from the last question is read again.
 */
@Composable
fun CardsCamera(
    holders: Map<Int, CardHolder>,
    read: Set<String>,
    round: String,
    onRead: (List<Pair<String, Int>>) -> Unit,
    modifier: Modifier = Modifier,
) {
    val access = rememberCameraAccess()
    var hasCamera by remember { mutableStateOf(true) }
    if (!access.isAllowed || !hasCamera) {
        if (access.isRefused || access.isAllowed) {
            Column(modifier.padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
                CameraOff(access, stringResource(R.string.school_cards_camera_off))
            }
        }
        return
    }

    val main = ContextCompat.getMainExecutor(LocalContext.current)
    val tell by rememberUpdatedState(onRead)
    val people by rememberUpdatedState(holders)
    var seen by remember { mutableStateOf<Reading?>(null) }
    val tracker = remember(round) { CardTracker() }
    val current by rememberUpdatedState(tracker)
    val measurer = rememberTextMeasurer()
    val done = MaterialTheme.colorScheme.tertiary

    PhoneCamera(
        label = stringResource(R.string.school_cards_camera),
        onFrame = { frame ->
            val tracking = current
            val reading = Reading(readCards(frame.toGray()), Size(frame.width.toFloat(), frame.height.toFloat()))
            main.execute {
                seen = reading
                val steady = tracking.track(reading.cards)
                if (tracking === current) tell(steady.mapNotNull { (number, choice) -> people[number]?.let { it.enrollmentId to choice } })
            }
        },
        onMissing = { hasCamera = false },
        modifier,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val shown = seen ?: return@Canvas
            for (card in shown.cards) {
                val holder = holders[card.number] ?: continue
                outline(card, shown.size, holder.name, if (holder.enrollmentId in read) done else Color.White, measurer)
            }
        }
    }
}

private class CardTracker {
    private var tracked = emptyList<TrackedCard>()

    fun track(cards: List<SeenCard>): List<Pair<Int, Int>> {
        tracked = trackCards(tracked, cards, SystemClock.uptimeMillis())
        return tracked.mapNotNull { card -> card.answer?.let { card.number to it.ordinal } }
    }
}

/** A card's outline and whose it is. From the back row a name would cover the cards beside it, so only the outline shows. */
private fun DrawScope.outline(
    card: SeenCard,
    picture: Size,
    name: String,
    color: Color,
    measurer: TextMeasurer,
) {
    // The picture fills the view, so its longer side is cut at both ends.
    val scale = maxOf(size.width / picture.width, size.height / picture.height)
    val left = (size.width - picture.width * scale) / 2
    val top = (size.height - picture.height * scale) / 2
    val corners = card.corners.map { Offset(left + it.x.toFloat() * scale, top + it.y.toFloat() * scale) }
    val path =
        Path().apply {
            moveTo(corners[0].x, corners[0].y)
            corners.drop(1).forEach { lineTo(it.x, it.y) }
            close()
        }
    drawPath(path, color, style = Stroke(5.dp.toPx(), join = StrokeJoin.Round))
    val width = corners.maxOf { it.x } - corners.minOf { it.x }
    if (width < NAME_ROOM.toPx()) return
    val words = measurer.measure(name, NAME)
    val middle = corners.sumOf { it.x.toDouble() }.toFloat() / corners.size
    drawText(words, Color.White, Offset(middle - words.size.width / 2f, corners.maxOf { it.y } + 4.dp.toPx()))
}

private val NAME_ROOM = 36.dp
private val NAME = TextStyle(fontSize = 15.sp, shadow = Shadow(Color.Black, blurRadius = 8f))

/** Its brightness alone, without the padding a camera leaves at the end of each line. */
fun ImageProxy.toGray(): GrayImage {
    val plane = planes[0]
    val buffer = plane.buffer.duplicate()
    val data = ByteArray(width * height)
    for (row in 0 until height) {
        buffer.position(row * plane.rowStride)
        buffer.get(data, row * width, width)
    }
    return GrayImage(data, width, height)
}
