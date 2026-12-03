package com.zoonk.android.feature.activities.sorting

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.ActivityBadge
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ExplainLine
import com.zoonk.android.feature.activities.ExplainLines
import com.zoonk.android.feature.activities.LineMarker
import com.zoonk.android.feature.activities.links
import com.zoonk.android.feature.activities.linksAnswer
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.balanced
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentCauseEffectChainFieldsNodesInner
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheck
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCauseEffectChainValue as CauseEffectContent

private typealias ChainNode = PlayableLibraryStepActivityContentCauseEffectChainFieldsNodesInner

val causeEffectChainRenderer =
    ActivityRenderer(
        badge = { ActivityBadge(R.string.activities_sorting_badge_link_causes, R.drawable.ic_flowchart) },
        canvas = { CauseEffectChainActivity(it) },
        explain =
            ActivityExplain({ (it.content as CauseEffectContent).value.check !is ChoiceCheck }) {
                CauseEffectChainExplain(it)
            },
    )

@Composable
private fun CauseEffectChainActivity(props: ActivityProps) {
    val content = (props.content as CauseEffectContent).value
    val fields = content.fields
    val nodes = remember(fields) { orderNodes(fields.nodes) { it.year } }
    val order = nodes.map { it.id }
    val truth = fields.links.map { CauseLink(it.from, it.to) }
    val isGuided = content.check is ChoiceCheck && !props.isExploring
    // The lesson's chain: when exploring, or when a checked screen's answer doesn't hold the learner's links (a choice check), as main's `startingLinks`.
    val isLessonChain = rememberSaveable { props.isExploring || (props.isChecked && props.answer.links == null) }
    var links by rememberSaveable(stateSaver = LinksSaver) {
        mutableStateOf(
            if (isLessonChain) {
                truth
            } else {
                props.answer.links
                    .orEmpty()
                    .map { (from, to) -> CauseLink(from, to) }
            },
        )
    }
    var causeId by rememberSaveable { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf("") }
    var announcement by remember { mutableStateOf("") }
    val centers = remember { mutableStateMapOf<String, Float>() }
    val resources = LocalResources.current
    val locked = props.isChecked || props.isLocked || props.isExploring
    val labelOf = { id: String -> fields.nodes.firstOrNull { it.id == id }?.label ?: id }

    fun update(next: List<CauseLink>) {
        links = next
        if (!isGuided) props.onAnswerChange(next.takeIf { it.isNotEmpty() }?.let { linksAnswer(it.map { link -> link.from to link.to }) })
    }

    fun linkTo(
        effectId: String,
        fromId: String,
    ) {
        val link = CauseLink(fromId, effectId)
        val cause = labelOf(fromId)
        val effect = labelOf(effectId)
        if (isGuided && link !in truth) {
            notice = resources.getString(R.string.activities_sorting_not_straight, cause, effect)
            announcement = notice
            return
        }
        val removing = link in links && !isGuided
        update(if (isGuided && link in links) links else links.toggle(link))
        notice =
            resources.getString(if (removing) R.string.activities_sorting_removed else R.string.activities_sorting_linked, cause, effect)
        announcement = notice
    }

    fun press(id: String) {
        val cause = causeId
        if (cause == null) {
            causeId = id
            notice = ""
            announcement = resources.getString(R.string.activities_sorting_cause_picked, labelOf(id))
            return
        }
        causeId = null
        if (cause == id) notice = "" else linkTo(id, cause)
    }

    val results =
        if (props.isChecked && !isGuided && !isLessonChain) {
            compareLinks(links, truth)
        } else {
            links.map { LinkResult(it, if (isGuided && !isLessonChain) LinkState.Correct else LinkState.Made) }
        }

    Box {
        ActivityCanvas {
            if (!isLessonChain) {
                Row(Modifier.padding(start = ARC_GUTTER.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    // What a press did is said where the hint was, and its room is held at a check.
                    Text(
                        causeId?.let { stringResource(R.string.activities_sorting_now_pick, labelOf(it)) }
                            ?: notice.ifEmpty { stringResource(R.string.activities_sorting_pick_cause) },
                        Modifier
                            .weight(1f)
                            .alignByBaseline()
                            .then(if (locked) Modifier.reservesRoom() else Modifier),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    if (!isGuided) {
                        Text(
                            pluralStringResource(R.plurals.activities_sorting_links_count, truth.size, links.size, truth.size),
                            Modifier.alignByBaseline(),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                        )
                    }
                }
            }

            val listLabel = stringResource(R.string.activities_sorting_causes_and_effects)
            val arcs = arcColors()
            Column(
                Modifier
                    .fillMaxWidth()
                    .drawBehind { drawArcs(results, centers, order, arcs) }
                    .padding(start = ARC_GUTTER.dp)
                    .semantics { contentDescription = listLabel },
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                nodes.forEach { node ->
                    NodeCard(
                        node = node,
                        isCause = causeId == node.id,
                        isCandidate = causeId != null && causeId != node.id,
                        enabled = !locked,
                        onPress = { press(node.id) },
                        onCancel = {
                            (causeId != null).also {
                                causeId = null
                                notice = ""
                            }
                        },
                        modifier = Modifier.onGloballyPositioned { centers[node.id] = it.positionInParent().y + it.size.height / 2f },
                    )
                }
            }

            val ownChecked = props.isChecked && !isGuided && !isLessonChain
            LinkList(
                // A missed link is drawn dashed on the chain; Explain names it.
                results = results.filter { it.state != LinkState.Missed },
                isLessonChain = isLessonChain,
                labelOf = labelOf,
                why = { link -> fields.links.firstOrNull { it.from == link.from && it.to == link.to }?.why },
                showWhy = !ownChecked && (isGuided || locked),
                remove =
                    when {
                        ownChecked -> RemoveRoom.Held
                        !locked && !isGuided -> RemoveRoom.Can
                        else -> RemoveRoom.None
                    },
                onRemove = { update(links.toggle(it)) },
            )
        }
        ActivityAnnouncement(if (locked) "" else announcement)
    }
}

@Composable
private fun NodeCard(
    node: ChainNode,
    isCause: Boolean,
    isCandidate: Boolean,
    enabled: Boolean,
    onPress: () -> Unit,
    onCancel: () -> Boolean,
    modifier: Modifier,
) {
    val shape = RoundedCornerShape(ZoonkRadius.option)
    val highlight = MaterialTheme.zoonk.vizHighlight
    val colors = MaterialTheme.colorScheme
    val locale = currentLocale()

    Column(
        modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clip(shape)
            .background(colors.surface)
            .then(
                when {
                    isCause -> Modifier.border(2.dp, highlight, shape)
                    isCandidate -> Modifier.dashedOutline(highlight)
                    else -> Modifier.border(1.dp, colors.outline, shape)
                },
            ).onKeyEvent { it.type == KeyEventType.KeyDown && it.key == Key.Escape && onCancel() }
            .toggleable(value = isCause, enabled = enabled, role = Role.Button, onValueChange = { onPress() })
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        val year = node.year
        if (year != null || isCause) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (year != null) {
                    Text(
                        formatNumber(year.toDouble(), locale, grouping = false),
                        color = colors.onSurfaceVariant,
                        style = MaterialTheme.typography.labelSmall.withTabularFigures(),
                    )
                }
                if (isCause) {
                    Text(
                        stringResource(R.string.activities_sorting_cause),
                        color = highlight,
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                    )
                }
            }
        }
        WholeWordsText(
            node.label,
            style =
                MaterialTheme.typography.bodyMedium
                    .copy(fontWeight = FontWeight.Medium)
                    .balanced(),
        )
    }
}

@Composable
private fun LinkList(
    results: List<LinkResult>,
    isLessonChain: Boolean,
    labelOf: (String) -> String,
    why: (CauseLink) -> String?,
    showWhy: Boolean,
    remove: RemoveRoom,
    onRemove: (CauseLink) -> Unit,
) {
    if (results.isEmpty()) return
    val colors = MaterialTheme.colorScheme
    val label = stringResource(if (isLessonChain) R.string.activities_sorting_how_they_connect else R.string.activities_sorting_your_links)
    val ledTo = stringResource(R.string.activities_sorting_led_to)

    Column(
        Modifier.padding(start = ARC_GUTTER.dp).semantics { contentDescription = label },
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        results.forEach { (link, state) ->
            val shape = RoundedCornerShape(ZoonkRadius.option)
            val tone =
                when (state) {
                    LinkState.Correct -> answerTone(picked = true, result = AnswerResult.Right)
                    LinkState.Incorrect -> answerTone(picked = true, result = AnswerResult.Wrong)
                    else -> null
                }
            Row(
                Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .then(
                        when {
                            state == LinkState.Missed -> Modifier.dashedOutline(colors.outline)
                            tone != null -> Modifier.background(tone.container).border(tone.border, shape)
                            else -> Modifier.border(1.dp, colors.outlineVariant, shape)
                        },
                    ).padding(start = 12.dp, top = 8.dp, bottom = 8.dp, end = if (remove == RemoveRoom.None) 12.dp else 0.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val note =
                    when (state) {
                        LinkState.Incorrect -> R.string.activities_sorting_not_a_link
                        LinkState.Missed -> R.string.activities_sorting_missed_link
                        else -> null
                    }?.let { stringResource(it) }
                Column(
                    Modifier.weight(1f).semantics(mergeDescendants = true) {
                        // Once checked, the mark says it; a reader still hears it.
                        if (remove == RemoveRoom.Held && note != null) stateDescription = note
                    },
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    LinkLine(labelOf(link.from), labelOf(link.to), ledTo)
                    note?.takeIf { remove != RemoveRoom.Held }?.let {
                        Text(it, color = colors.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                    }
                    why(link)?.takeIf { showWhy && state != LinkState.Incorrect }?.let {
                        RichText(it, style = MaterialTheme.typography.bodyMedium.copy(color = colors.onSurfaceVariant))
                    }
                }
                if (remove == RemoveRoom.None) {
                    StateIcon(state)
                }
                if (remove == RemoveRoom.Held) {
                    // The remove button's room, with the link's mark in it, so no row changes size.
                    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) { StateIcon(state) }
                }
                if (remove == RemoveRoom.Can) {
                    IconButton(onClick = { onRemove(link) }) {
                        Icon(
                            painterResource(R.drawable.ic_close),
                            contentDescription =
                                stringResource(
                                    R.string.activities_sorting_remove_link,
                                    labelOf(link.from),
                                    labelOf(link.to),
                                ),
                            modifier = Modifier.size(16.dp),
                            tint = colors.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

private enum class RemoveRoom { Can, Held, None }

/** Why each link of the story holds, the links the learner missed named, and the ones that aren't in it. */
@Composable
private fun CauseEffectChainExplain(checked: ActivityChecked) {
    val fields = (checked.content as CauseEffectContent).value.fields
    val truth = fields.links.map { CauseLink(it.from, it.to) }
    val learner =
        checked.answer.links
            .orEmpty()
            .map { (from, to) -> CauseLink(from, to) }
    val labelOf = { id: String -> fields.nodes.firstOrNull { it.id == id }?.label ?: id }
    val ledTo = stringResource(R.string.activities_sorting_led_to)

    ExplainLines {
        compareLinks(learner, truth).forEach { (link, state) ->
            ExplainLine(
                note = {
                    if (state == LinkState.Incorrect) {
                        Text(stringResource(R.string.activities_sorting_not_a_link))
                    } else {
                        Column {
                            if (state == LinkState.Missed) {
                                Text(
                                    stringResource(R.string.activities_sorting_missed_link),
                                    color = MaterialTheme.colorScheme.onSurface,
                                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                                )
                            }
                            fields.links.firstOrNull { it.from == link.from && it.to == link.to }?.let { RichText(it.why) }
                        }
                    }
                },
            ) { LinkLine(labelOf(link.from), labelOf(link.to), ledTo) }
        }
    }
}

/** Main's cause, arrow and effect, read as "cause led to effect"; the arrow turns with right-to-left text. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun LinkLine(
    cause: String,
    effect: String,
    ledTo: String,
) {
    val style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)
    FlowRow(
        Modifier.clearAndSetSemantics { contentDescription = "$cause $ledTo $effect" },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(cause, style = style)
        LineMarker(style) {
            Icon(
                painterResource(R.drawable.ic_arrow_forward),
                contentDescription = null,
                modifier = Modifier.size(14.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(effect, style = style)
    }
}

@Composable
private fun StateIcon(state: LinkState) {
    val colors = MaterialTheme.colorScheme
    val (icon, tint) =
        when (state) {
            LinkState.Correct -> R.drawable.ic_check to colors.tertiary
            LinkState.Incorrect -> R.drawable.ic_close to colors.error
            LinkState.Missed -> R.drawable.ic_radio_button_unchecked to colors.tertiary
            LinkState.Made -> return
        }
    LineMarker(MaterialTheme.typography.bodyMedium) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(16.dp), tint = tint)
    }
}

private data class ArcColors(
    val made: Color,
    val correct: Color,
    val incorrect: Color,
    val missed: Color,
)

@Composable
private fun arcColors() =
    ArcColors(
        made = MaterialTheme.colorScheme.tertiary,
        correct = MaterialTheme.colorScheme.tertiary,
        incorrect = MaterialTheme.colorScheme.error,
        missed = MaterialTheme.colorScheme.tertiary.copy(alpha = MISSED_ALPHA),
    )

/** Main's arcs: from each cause's card to its effect's, bowing into the gutter at the start, an arrow at the effect. */
private fun DrawScope.drawArcs(
    results: List<LinkResult>,
    centers: Map<String, Float>,
    order: List<String>,
    colors: ArcColors,
) {
    val gutter = ARC_GUTTER.dp.toPx()
    val end = END_OFFSET.dp.toPx()
    val x = { value: Float -> if (layoutDirection == LayoutDirection.Rtl) size.width - value else value }
    results.forEach { (link, state) ->
        val from = centers[link.from] ?: return@forEach
        val to = centers[link.to] ?: return@forEach
        val span = kotlin.math.abs(order.indexOf(link.to) - order.indexOf(link.from))
        val bend = gutter - arcDepth(span).dp.toPx()
        val start = from - end
        val finish = to + end
        val color =
            when (state) {
                LinkState.Made -> colors.made
                LinkState.Correct -> colors.correct
                LinkState.Incorrect -> colors.incorrect
                LinkState.Missed -> colors.missed
            }
        val dashed = state == LinkState.Incorrect || state == LinkState.Missed
        val stroke =
            Stroke(
                width = ARC_WIDTH.dp.toPx(),
                cap = StrokeCap.Round,
                pathEffect = if (dashed) PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 5.dp.toPx())) else null,
            )
        drawPath(
            Path().apply {
                moveTo(x(gutter), start)
                cubicTo(x(bend), start, x(bend), finish, x(gutter), finish)
            },
            color,
            style = stroke,
        )
        val head = ARROW.dp.toPx()
        val tip = Offset(x(gutter), finish)
        val back = if (layoutDirection == LayoutDirection.Rtl) head else -head
        drawPath(
            Path().apply {
                moveTo(tip.x + back, tip.y - head * ARROW_SPREAD)
                lineTo(tip.x, tip.y)
                lineTo(tip.x + back, tip.y + head * ARROW_SPREAD)
            },
            color,
            style = Stroke(ARC_WIDTH.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

private val LinksSaver =
    listSaver<List<CauseLink>, String>(
        save = { links -> links.flatMap { listOf(it.from, it.to) } },
        restore = { saved -> saved.chunked(2).map { (from, to) -> CauseLink(from, to) } },
    )

private const val END_OFFSET = 5
private const val ARC_WIDTH = 2.5f
private const val ARROW = 7f
private const val ARROW_SPREAD = 0.6f
private const val MISSED_ALPHA = 0.7f
