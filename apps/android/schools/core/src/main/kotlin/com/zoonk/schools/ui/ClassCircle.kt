package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.LetterMark
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeSchoolDayOutputClassesInner
import java.time.Instant
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

enum class CircleState { Plain, Now, Done, Untaken, Accounted, Picked, Chosen }

/** What its circle says to whoever runs the school: late to be taken, or taken with nobody unexplained. */
fun SeeSchoolDayOutputClassesInner.circleAt(now: Instant): CircleState =
    when {
        untaken.any { it.lateAt.toJavaInstant() <= now } -> CircleState.Untaken
        came != null && unexplained == 0L -> CircleState.Accounted
        else -> CircleState.Plain
    }

@Composable
fun ClassCircle(
    name: String,
    modifier: Modifier = Modifier,
    size: Dp = 52.dp,
    state: CircleState = CircleState.Plain,
    needed: Int = 0,
    crest: ShownSchool? = null,
    isNamed: Boolean = false,
    plainColor: Color = MaterialTheme.colorScheme.surfaceContainerHigh,
    art: (@Composable (Dp) -> Unit)? = null,
) {
    val colors = MaterialTheme.colorScheme
    val blue = colors.tertiary
    val fill =
        when (state) {
            CircleState.Plain -> plainColor
            CircleState.Picked -> colors.onSurface
            CircleState.Done, CircleState.Accounted -> blue.copy(alpha = 0.15f)
            else -> colors.surface
        }
    val edge =
        when (state) {
            CircleState.Now -> {
                Modifier
                    .drawBehind { drawCircle(blue.copy(alpha = 0.14f), radius = this.size.width / 2 + 6.dp.toPx()) }
                    .border(2.dp, blue, CircleShape)
            }

            CircleState.Chosen -> {
                Modifier.border(2.dp, colors.onSurface, CircleShape)
            }

            CircleState.Untaken -> {
                Modifier.drawBehind {
                    val dash = 3.dp.toPx()
                    val stroke = Stroke(1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash)))
                    drawCircle(colors.onSurfaceVariant, radius = this.size.width / 2 - stroke.width / 2, style = stroke)
                }
            }

            else -> {
                Modifier
            }
        }
    val description =
        when (state) {
            CircleState.Now -> stringResource(R.string.school_look_now)
            CircleState.Untaken -> stringResource(R.string.school_look_untaken)
            CircleState.Done -> stringResource(R.string.school_look_taken)
            CircleState.Accounted -> stringResource(R.string.school_look_accounted)
            CircleState.Picked -> stringResource(R.string.school_look_picked)
            else -> null
        }
    val words = listOfNotNull(name.takeUnless { isNamed }, description, crest?.name).joinToString()
    Box(
        modifier.size(size).semantics { if (words.isNotEmpty()) contentDescription = words },
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(size).background(fill, CircleShape).then(edge), contentAlignment = Alignment.Center) {
            if (art != null) {
                art(size * 0.58f)
            } else {
                val mark = remember(name) { classMark(name) }
                LetterMark(
                    mark,
                    size,
                    when (mark.length) {
                        1, 2 -> 0.34f
                        3 -> 0.29f
                        else -> 0.23f
                    },
                    if (state == CircleState.Picked) colors.surface else colors.onSurface,
                    MaterialTheme.typography.titleMedium,
                )
            }
        }
        if (state == CircleState.Done) {
            Icon(
                painterResource(ZoonkR.drawable.ic_check),
                null,
                Modifier
                    .align(
                        Alignment.BottomEnd,
                    ).size(size * 0.38f)
                    .background(blue, CircleShape)
                    .border(2.dp, colors.surface, CircleShape)
                    .padding(4.dp),
                tint = colors.surface,
            )
        }
        crest?.let { SchoolCrest(it, Modifier.align(Alignment.BottomStart), size = size * 0.36f) }
        if (needed > 0) {
            CountMark(
                needed,
                pluralStringResource(R.plurals.school_look_unexplained, needed, needed),
                Modifier.align(Alignment.TopEnd).offset(5.dp, (-5).dp),
                needed = true,
            )
        }
    }
}

data class RoadStop(
    val key: String,
    val name: String,
    val state: CircleState = CircleState.Plain,
    val time: String? = null,
    val later: Boolean = false,
    val crest: ShownSchool? = null,
    val art: (@Composable (Dp) -> Unit)? = null,
    val open: () -> Unit,
)

@Composable
fun DayRoad(
    stops: List<RoadStop>,
    modifier: Modifier = Modifier,
) {
    if (stops.size < 2) return
    val edge = 52.dp * glyphScale()
    val now = stops.indexOfFirst { it.state == CircleState.Now }
    val scroll = rememberLazyListState()
    LaunchedEffect(stops.getOrNull(now)?.key) {
        if (now >= 0) scroll.scrollToItem((now - 1).coerceAtLeast(0))
    }
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val step = ((maxWidth - edge) / stops.lastIndex).coerceIn(edge + 20.dp, edge + 96.dp)
        LazyRow(state = scroll) {
            itemsIndexed(stops, key = { _, item -> item.key }) { index, stop ->
                Row(Modifier.padding(vertical = 8.dp)) {
                    Column(
                        Modifier.width(edge).clickable(role = Role.Button, onClick = stop.open),
                        Arrangement.spacedBy(8.dp),
                        Alignment.CenterHorizontally,
                    ) {
                        ClassCircle(stop.name, size = edge, state = stop.state, crest = stop.crest, art = stop.art)
                        stop.time?.let {
                            Text(
                                it,
                                style = MaterialTheme.zoonkType.data,
                                color =
                                    if (index ==
                                        now
                                    ) {
                                        MaterialTheme.colorScheme.tertiary
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    },
                            )
                        }
                    }
                    val next = stops.getOrNull(index + 1)
                    if (next != null && next.later != stop.later) {
                        Spacer(Modifier.width(32.dp))
                    } else if (next != null) {
                        val color =
                            if (stop.state ==
                                CircleState.Done
                            ) {
                                MaterialTheme.colorScheme.tertiary
                            } else {
                                MaterialTheme.colorScheme.surfaceContainerHighest
                            }
                        Spacer(
                            Modifier
                                .padding(top = edge / 2)
                                .width(step - edge)
                                .height(2.dp)
                                .background(color),
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SubjectRow(
    subjects: List<RoadStop>,
    current: String?,
    modifier: Modifier = Modifier,
    add: (@Composable () -> Unit)? = null,
) {
    FlowRow(modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
        for (subject in subjects) {
            val chosen = subject.key == current
            Column(
                Modifier.width(108.dp * glyphScale()).selectable(chosen, role = Role.Tab, onClick = subject.open).padding(vertical = 4.dp),
                Arrangement.spacedBy(6.dp),
            ) {
                ClassCircle(subject.name, state = if (chosen) CircleState.Chosen else CircleState.Plain, isNamed = true, art = subject.art)
                Text(
                    subject.name,
                    style = MaterialTheme.typography.labelMedium,
                    color = if (chosen) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        add?.invoke()
    }
}
