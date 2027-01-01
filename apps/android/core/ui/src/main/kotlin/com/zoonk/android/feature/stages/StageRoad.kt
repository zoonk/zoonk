package com.zoonk.android.feature.stages

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.toSize
import com.zoonk.android.R
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.color
import com.zoonk.android.ui.components.keyboardRing
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.isLargeText
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.GoalNumber

/** From the middle of the buddy to the number beside it. */
private val BUDDY_SIDE = 32.dp

/** From the buddy's feet to the bottom of its bubble, clear of the marks beside it. */
private val SAID_ABOVE = 35.dp
private val SAID_PADDING = DpSize(10.dp, 4.dp)

/** The buddy's bubble, whose small corner is on the side it stands. */
private val SAID_AHEAD = RoundedCornerShape(14.dp, 14.dp, 14.dp, 4.dp)
private val SAID_BEHIND = RoundedCornerShape(14.dp, 14.dp, 4.dp, 14.dp)

enum class RoadCloser { Trickster, Call }

data class RoadMark(
    val stage: Long,
    val title: String,
    val closer: RoadCloser? = null,
    val done: Boolean = false,
    val route: AppRoute? = null,
    /** Done without a lesson studied, since the learner already knew it. */
    val known: Boolean = false,
)

data class Road(
    val marks: List<RoadMark>,
    /** Index among stages and closers, or marks.size at the flag. */
    val current: Int,
    val goal: String,
    val reachesGoal: Boolean,
    val days: String? = null,
) {
    fun finishedAhead(stage: Long): Boolean = current < 0 || marks.getOrNull(current)?.let { it.stage < stage } == true
}

@Composable
fun StageRoad(
    road: Road,
    buddy: BuddyLook,
    onMark: (AppRoute) -> Unit,
    onGoal: () -> Unit,
    modifier: Modifier = Modifier,
    selectedStage: Long? = null,
    progress: GoalNumber? = null,
) {
    RoadStrip(road, buddy, modifier, selectedStage, onMark, onGoal, progress = progress)
}

internal class RoadLayout(
    private val road: Road,
    width: Dp,
    selectedStage: Long?,
    large: Boolean,
    fromStage: Long? = null,
    tall: Boolean = fromStage != null,
    margin: Dp = 16.dp,
) {
    private val story = fromStage != null
    val onRoad = road.marks.getOrNull(road.current)?.closer != null
    val atGoal = road.reachesGoal && road.current == road.marks.size
    val selected = road.marks.indexOfFirst { it.stage == selectedStage && it.closer == null }
    private val from = road.marks.indexOfFirst { it.stage == fromStage && it.closer == null }
    val finished = if (fromStage != null && road.finishedAhead(fromStage)) from else -1
    private val focus =
        when {
            finished >= 0 -> place(finished)
            selected >= 0 -> place(selected)
            else -> road.current
        }
    private val anchor = if (finished >= 0 || width >= 640.dp || (story && !onRoad && !large)) width / 2 else width * 0.42f

    private fun place(index: Int) = if (onRoad && index >= road.current) index + 1 else index

    val target = if (large) 68.dp else 48.dp
    private val largeDisc = if (large) 64.dp else 44.dp
    private val smallDisc = if (large) 56.dp else 36.dp
    private val starts = road.marks.firstOrNull()?.stage == 1L

    /** Where the flag stands so its drawing ends on the page's edge: its target is 16dp wider on that side. */
    private val edge = width - margin - (target / 2 - 16.dp)
    private val first = margin + (if (road.current == 0 || selected == 0) largeDisc else smallDisc) / 2
    private val beside = if (tall) 42.dp else 28.dp

    /** On a page a plan that fits whole goes from the page's edge to the flag at the other, however few its places. */
    private val step =
        when {
            large -> (width * 0.23f).coerceIn(72.dp, 86.dp)
            story -> (width - anchor - 94.dp).coerceIn(56.dp, 82.dp)
            else -> 66.dp
        }.let { step ->
            if (story || !starts || !road.reachesGoal) {
                step
            } else {
                maxOf(step, (edge - first - (if (atGoal) beside else 0.dp)) / place(road.marks.size))
            }
        }
    private val toFlag =
        if (atGoal) {
            step * (road.current - focus) + beside
        } else {
            step *
                (place(road.marks.size) - focus)
        }

    /** On a page the road never starts after the page's edge, nor ends before the flag's. */
    private val origin: Dp =
        run {
            val ends = if (road.reachesGoal) maxOf(anchor, edge - toFlag) else anchor
            when {
                story -> anchor
                starts -> minOf(ends, first + step * (focus - place(0)))
                else -> ends
            }
        }

    fun x(index: Int): Dp = origin + step * (place(index) - focus)

    val here = origin + step * (road.current - focus)
    val travel = if (from >= 0 && finished < 0) here - x(from) else 0.dp
    private val finish = origin + toFlag
    val dots = !road.reachesGoal || finish > edge + 0.5.dp
    val flag = if (dots) edge else finish
    val end = if (dots) flag - 40.dp else flag
    val start = if (starts) x(0) else null

    /** Where the last mark may stand: up to the second dot, since it takes the first one's room. */
    val last = if (dots) minOf(end - target / 2 + 11.dp, flag - target) else end - target / 2 - 4.dp

    fun visible() =
        road.marks.indices.filter {
            x(it) + maxOf(travel, 0.dp) >= target / 2 && x(it) + minOf(travel, 0.dp) <= last
        }

    val meetsDots =
        visible().lastOrNull()?.let { x(it) + (if (it == road.current) largeDisc / 2 + 6.dp else smallDisc / 2) > end - 8.dp } == true
}

@Composable
internal fun RoadStrip(
    road: Road,
    buddy: BuddyLook,
    modifier: Modifier = Modifier,
    selectedStage: Long? = null,
    onMark: ((AppRoute) -> Unit)? = null,
    onGoal: (() -> Unit)? = null,
    fromStage: Long? = null,
    progress: GoalNumber? = null,
    jump: () -> Float = { 1f },
) {
    val story = fromStage != null
    val large = isLargeText()
    val tall = story && !stageIsShort()
    val colors = MaterialTheme.colorScheme
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val direction = if (rtl) -1f else 1f
    val margin = pageMargin()
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val width = maxWidth
        val layout =
            remember(road, width, selectedStage, large, fromStage, tall, margin) {
                RoadLayout(road, width, selectedStage, large, fromStage, tall, margin)
            }
        val half = layout.target / 2
        val travel = layout.travel
        val landed by remember(jump) { derivedStateOf { jump() >= 1f } }
        val feet = if (large) 32.dp else 24.dp
        val below = half + 8.dp
        val said = progress?.takeIf { it.total > 0 }?.words()
        val saidStyle =
            MaterialTheme.typography.titleSmall
                .copy(fontWeight = FontWeight.SemiBold)
                .withTabularFigures()
        val saidText = rememberTextMeasurer().measure(said.orEmpty(), saidStyle, softWrap = false, maxLines = 1).size
        val saidSize = with(LocalDensity.current) { saidText.toSize().toDpSize() } + SAID_PADDING * 2
        val drawing =
            (
                if (tall) {
                    288.dp
                } else if (story) {
                    188.dp
                } else {
                    132.dp
                }
            ) + (half - 24.dp) * 2
        val height = if (said == null) drawing else maxOf(drawing, below + feet + SAID_ABOVE + saidSize.height)
        val marks = remember(layout) { layout.visible() }
        val slide = { travel * (1f - jump()) }
        Column {
            Box(
                Modifier.fillMaxWidth().height(height).clipToBounds(),
            ) {
                RoadTrack(layout, below, direction, slide)
                marks.forEach { index ->
                    val mark = road.marks[index]
                    val chosen = index == layout.selected
                    val current = index == road.current
                    val finished = index == layout.finished
                    val done = mark.done
                    val name =
                        when (mark.closer) {
                            RoadCloser.Call -> stringResource(R.string.story_road_call, mark.stage)
                            RoadCloser.Trickster -> stringResource(R.string.story_road_trickster, mark.stage)
                            null -> stageName(mark.stage) + ", " + mark.title
                        }
                    val suffix =
                        when {
                            current -> stringResource(R.string.plan_you_are_here_suffix)
                            mark.known -> ", " + stringResource(R.string.plan_skipped)
                            done -> stringResource(R.string.plan_done_suffix)
                            else -> ""
                        }
                    val position =
                        Modifier
                            .align(Alignment.BottomStart)
                            .offset(x = layout.x(index) - half, y = half - below)
                            .graphicsLayer {
                                val shift = if (layout.onRoad && index >= road.current) 0.dp else slide()
                                translationX = direction * shift.toPx()
                                val x = layout.x(index) + shift
                                val last = if (layout.dots || layout.onRoad) layout.last else layout.last + shift
                                alpha = (minOf(x - half, last - x) / 4.dp + 1f).coerceIn(0f, 1f)
                            }.size(layout.target)
                    Box(
                        position.roadTarget(name + suffix, chosen, onMark?.let { open -> mark.route?.let { { open(it) } } }),
                        contentAlignment = Alignment.Center,
                    ) {
                        RoadSymbol(mark, (current && landed) || finished, chosen, large)
                    }
                }
                Box(
                    Modifier
                        .align(Alignment.BottomStart)
                        .offset(layout.flag - half, half - below)
                        .size(layout.target)
                        .graphicsLayer { if (!layout.dots && !layout.onRoad) translationX = direction * slide().toPx() }
                        .roadTarget(listOfNotNull(road.goal, road.days).joinToString(", "), false, onGoal),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(painterResource(R.drawable.ic_flag), null, Modifier.size(24.dp), tint = colors.onSurface)
                }
                if (layout.here in half..layout.last || (layout.atGoal && !layout.dots)) {
                    Box(
                        Modifier
                            .align(Alignment.BottomStart)
                            .offset(layout.here - width / 2, -below - feet)
                            .fillMaxWidth()
                            .graphicsLayer {
                                translationY = if (layout.onRoad || layout.atGoal) feet.toPx() * jump() else 0f
                            },
                        contentAlignment = Alignment.BottomCenter,
                    ) {
                        StandingBuddy(
                            buddy,
                            if (tall) 144.dp else 84.dp,
                            expression = BuddyExpression.Happy,
                            reaction = if (story && layout.finished < 0) ActReaction(BuddyAct.Hop) else null,
                        )
                    }
                    if (said != null) {
                        // The buddy says it, ahead or, where the page's edge is near, behind. The small corner is toward
                        // who says it.
                        val ahead = layout.here + BUDDY_SIDE
                        val back = layout.here - BUDDY_SIDE - saidSize.width
                        val behind = ahead + saidSize.width > width - margin && back >= 0.dp
                        val start = if (behind) back else minOf(ahead, width - saidSize.width)
                        Text(
                            said,
                            Modifier
                                .align(Alignment.BottomStart)
                                .offset(start, -below - (if (layout.onRoad || layout.atGoal) 0.dp else feet) - SAID_ABOVE)
                                .background(colors.tertiary.copy(alpha = 0.15f), if (behind) SAID_BEHIND else SAID_AHEAD)
                                .padding(SAID_PADDING.width, SAID_PADDING.height),
                            maxLines = 1,
                            softWrap = false,
                            style = saidStyle,
                            color = colors.onTertiaryContainer,
                        )
                    }
                }
            }
            road.days?.let { days ->
                Text(
                    days,
                    Modifier
                        .padding(horizontal = margin)
                        .layout { text, constraints ->
                            val label = text.measure(constraints.copy(minWidth = 0))
                            val x = (layout.flag - margin).roundToPx() - label.width / 2
                            layout(constraints.maxWidth, (label.height - 14.dp.roundToPx()).coerceAtLeast(0)) {
                                label.placeRelative(x.coerceIn(0, constraints.maxWidth - label.width), -14.dp.roundToPx())
                            }
                        }.clearAndSetSemantics {},
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                )
            }
        }
    }
}

@Composable
private fun RoadTrack(
    layout: RoadLayout,
    below: Dp,
    direction: Float,
    slide: () -> Dp,
) {
    val colors = MaterialTheme.colorScheme
    Canvas(Modifier.fillMaxSize()) {
        val shift = slide()
        val y = size.height - below.toPx()
        val start =
            layout.start
                ?.plus(shift)
                ?.toPx()
                ?.coerceAtLeast(0f) ?: 0f
        val dots = layout.end.toPx()
        val end = if (layout.dots) dots - 8.dp.toPx() else (if (layout.onRoad) layout.end else layout.end + shift).toPx()
        val here = if (layout.atGoal) end else layout.here.toPx().coerceIn(0f, end)
        val stroke = 3.dp.toPx()
        scale(direction, 1f) {
            drawLine(colors.surfaceContainerHighest, Offset(start, y), Offset(end, y), stroke)
            if (here > start) {
                val fade = if (start == 0f && !layout.atGoal) colors.tertiary.copy(alpha = 0f) else colors.tertiary
                drawLine(
                    Brush.horizontalGradient(listOf(fade, colors.tertiary), endX = 40.dp.toPx()),
                    Offset(start, y),
                    Offset(here, y),
                    stroke,
                )
            }
            if (layout.dots) {
                for (i in (if (layout.meetsDots) 1 else 0)..2) {
                    drawCircle(colors.onSurface.copy(alpha = 0.2f), (3.5f - i * 0.75f).dp.toPx(), Offset(dots + (i * 12).dp.toPx(), y))
                }
            }
        }
    }
}

@Composable
private fun Modifier.roadTarget(
    name: String,
    chosen: Boolean,
    click: (() -> Unit)?,
): Modifier {
    val target = if (click == null) this else keyboardRing(CircleShape).clickable(role = Role.Button, onClick = click)
    return target.clearAndSetSemantics {
        contentDescription = name
        if (chosen) selected = true
    }
}

@Composable
fun RoadSymbol(
    mark: RoadMark,
    current: Boolean,
    chosen: Boolean,
    large: Boolean,
    inList: Boolean = false,
) {
    val colors = MaterialTheme.colorScheme
    val done = mark.done
    val closer = mark.closer
    val known = done && mark.known
    // A stage ahead becomes the ring; one that's done keeps its check inside it.
    val ring = chosen && !done
    val active = current || ring
    val size =
        when {
            inList -> if (large && closer == null) 56.dp else 36.dp
            closer != null -> if (current) 48.dp else 40.dp
            active -> if (large) 64.dp else 44.dp
            else -> if (large) 56.dp else 36.dp
        }
    val halo =
        when (closer) {
            RoadCloser.Trickster -> MaterialTheme.zoonk.trickster
            RoadCloser.Call -> LearnKind.Conversation.color
            null -> colors.tertiary
        }
    val filled = closer == null && (current || (done && !known))
    val outline =
        when {
            ring && !current -> Modifier.border(2.dp, colors.onSurface, CircleShape)
            !filled && closer == null -> Modifier.border(1.dp, colors.onSurface.copy(alpha = 0.3f), CircleShape)
            else -> Modifier
        }
    Box(
        Modifier
            .size(size)
            .drawBehind {
                if (current) drawCircle(halo.copy(alpha = 0.25f), size.toPx() / 2 + 6.dp.toPx())
                if (chosen && done && !current) {
                    drawCircle(colors.background, size.toPx() / 2 + 4.dp.toPx())
                    drawCircle(colors.onSurface, size.toPx() / 2 + 3.dp.toPx(), style = Stroke(2.dp.toPx()))
                }
            }.background(if (filled) colors.tertiary else colors.background, CircleShape)
            .then(outline),
        contentAlignment = Alignment.Center,
    ) {
        val fade = Modifier.alpha(if (done && !inList) 0.4f else 1f)
        when {
            closer == RoadCloser.Trickster -> {
                Trickster(fade.size(size - if (inList) 8.dp else 4.dp), face = true)
            }

            closer == RoadCloser.Call -> {
                Icon(painterResource(LearnKind.Conversation.icon), null, fade.size(20.dp), tint = halo)
            }

            known -> {
                Icon(painterResource(R.drawable.ic_fast_forward_filled), null, Modifier.size(18.dp), tint = colors.onSurfaceVariant)
            }

            done -> {
                Icon(painterResource(R.drawable.ic_check), null, Modifier.size(20.dp), tint = colors.background)
            }

            else -> {
                RoadNumber(mark.stage, active, current)
            }
        }
    }
}

@Composable
fun RoadNumber(
    number: Long,
    active: Boolean = false,
    filled: Boolean = false,
) {
    val style = if (active) MaterialTheme.typography.titleMedium else MaterialTheme.typography.titleSmall
    Text(
        formatNumber(number.toDouble(), currentLocale()),
        Modifier.padding(horizontal = 2.dp),
        style = style.withTabularFigures().copy(fontWeight = FontWeight.SemiBold),
        color = if (filled) MaterialTheme.colorScheme.background else MaterialTheme.colorScheme.onSurface,
        maxLines = 1,
        autoSize = TextAutoSize.StepBased(minFontSize = 8.sp, maxFontSize = style.fontSize),
    )
}
