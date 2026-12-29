package com.zoonk.android.feature.result

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.key
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.StepPagerActions
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.stepHeading
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.LocalBarNoteRoom
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.rememberBarScrollState

class ResultStep(
    val id: String,
    val beside: Boolean = false,
    val title: String? = null,
    val centered: Boolean = false,
    val skipLabel: String? = null,
    /** The step's main action, beside the quiet way on [skipLabel] names. */
    val action: (@Composable (main: Modifier) -> Unit)? = null,
    val inner: InnerSteps? = null,
    val content: @Composable () -> Unit,
)

class InnerSteps(
    val label: String,
    val steps: List<ResultStep>,
)

class ResultSteps internal constructor(
    private val steps: List<ResultStep>,
    val index: Int,
    private val innerIndex: Int?,
    private val move: (ResultStep, Int?) -> Unit,
    private val backInto: (ResultStep) -> Int?,
) {
    val outer = steps[index]
    private val inner = outer.inner?.steps.orEmpty()
    val current = innerIndex?.let { inner[it] } ?: outer
    val key = if (innerIndex == null) outer.id else "${outer.id}/${current.id}"
    val count = steps.size
    val dots = if (innerIndex == null) count else inner.size
    val position = innerIndex ?: index
    val opens = innerIndex == null && inner.isNotEmpty()
    private val last = position == dots - 1
    val canJumpInside = inner.isNotEmpty() && (opens || !last)
    val atEnd = last && index == steps.lastIndex && !opens

    fun onKey(event: KeyEvent): Boolean {
        when (event.key) {
            Key.DirectionLeft -> back()
            Key.DirectionRight if !atEnd && current.skipLabel == null -> if (opens) open() else next()
            else -> return false
        }
        return true
    }

    private fun open() = move(outer, 0)

    fun end() {
        if (inner.isEmpty()) move(steps.last(), null) else move(outer, inner.lastIndex)
    }

    private fun back() {
        if (innerIndex != null) {
            move(outer, (innerIndex - 1).takeIf { it >= 0 })
        } else {
            steps.getOrNull(index - 1)?.let { move(it, backInto(it)) }
        }
    }

    private fun next() {
        if (innerIndex != null && !last) {
            move(outer, innerIndex + 1)
        } else {
            steps.getOrNull(index + 1)?.let { move(it, null) }
        }
    }

    @Composable
    fun Content(modifier: Modifier = Modifier) {
        StepColumn(modifier, key, current.content)
    }

    @Composable
    fun Actions(
        ask: (@Composable () -> Unit)? = null,
        finalAction: @Composable (Modifier) -> Unit,
    ) {
        StepPagerActions(
            onBack = if (index > 0 || innerIndex != null) ::back else null,
            onNext = if (index < steps.lastIndex || (innerIndex != null && !last)) ::next else null,
            nextLabel = if (innerIndex == null || last) steps.getOrNull(index + 1)?.title else null,
            skipLabel = current.skipLabel,
            action = current.action,
            ask = ask,
            open =
                outer.inner?.takeIf { opens }?.let { group ->
                    { main -> Button(onClick = ::open, modifier = main) { Text(group.label) } }
                },
            finalAction = finalAction,
        )
    }
}

class ResultPlace internal constructor(
    internal val reached: String?,
    internal val inside: Int?,
    internal val walked: List<String>,
    internal val move: (String, Int?, List<String>) -> Unit,
)

@Composable
fun rememberResultPlace(): ResultPlace {
    var reached by rememberSaveable { mutableStateOf<String?>(null) }
    var inside by rememberSaveable { mutableStateOf<Int?>(null) }
    var walked by rememberSaveable { mutableStateOf(emptyList<String>()) }
    return ResultPlace(reached, inside, walked) { id, page, history ->
        reached = id
        inside = page
        walked = history
    }
}

@Composable
fun rememberResultSteps(
    items: List<ResultStep>,
    startAtEnd: Boolean,
    wide: Boolean = false,
    place: ResultPlace = rememberResultPlace(),
    onMove: (String) -> Unit = {},
): ResultSteps {
    val steps =
        items.ifEmpty {
            listOf(ResultStep("unsupported") { StepTitle(stringResource(R.string.cannot_show_yet), Modifier.stepHeading()) })
        }
    val reached = place.reached ?: if (startAtEnd) steps.last().id else steps.first().id
    val shown = if (wide) steps.filterNot { it.beside }.ifEmpty { steps } else steps
    val reachedIndex = steps.indexOfFirst { it.id == reached }.coerceAtLeast(0)
    val index = (0..reachedIndex).count { !wide || !steps[it].beside }.coerceAtLeast(1) - 1
    val outer = shown[index]
    val inner =
        place.inside?.takeIf {
            reached == outer.id && it in
                outer.inner
                    ?.steps
                    .orEmpty()
                    .indices
        }
    return ResultSteps(
        shown,
        index,
        inner,
        move = { to, page ->
            onMove(outer.id)
            val walked =
                when {
                    to == outer -> place.walked
                    inner == null -> place.walked - outer.id
                    else -> (place.walked - outer.id) + outer.id
                }
            place.move(to.id, page, walked)
        },
        backInto = { step ->
            step.inner
                ?.steps
                ?.lastIndex
                ?.takeIf { step.id in place.walked }
        },
    )
}

/**
 * Scrolls on the whole pane, margins included, with the step held to a readable column on the page
 * before a fold. A new [step] starts at its top.
 */
@Composable
fun StepColumn(
    modifier: Modifier = Modifier,
    step: Any? = null,
    content: @Composable () -> Unit,
) {
    BeforeFold(modifier) { beforeFold ->
        key(step) {
            val noteRoom = LocalBarNoteRoom.current
            Box(
                beforeFold.fillMaxSize().barNoteViewport(noteRoom).verticalScroll(rememberBarScrollState()),
                contentAlignment = Alignment.TopCenter,
            ) {
                Column(
                    Modifier.taskColumn().padding(vertical = 24.dp),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) {
                    content()
                    BarNoteInPage(noteRoom)
                }
            }
        }
    }
}
