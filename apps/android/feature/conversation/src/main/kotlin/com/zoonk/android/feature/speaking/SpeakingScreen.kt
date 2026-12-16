package com.zoonk.android.feature.speaking

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.value
import com.zoonk.android.feature.conversation.criterionGloss
import com.zoonk.android.feature.conversation.inLanguage
import com.zoonk.android.feature.conversation.spokenList
import com.zoonk.android.feature.conversation.taskActivity
import com.zoonk.android.feature.conversation.taskMinutes
import com.zoonk.android.feature.conversation.taskRoleLabel
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NOTICE_PADDING
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.api.models.SpeakingPaper
import com.zoonk.api.models.SpeakingPaperTask
import java.util.UUID
import kotlin.math.roundToLong

@Composable
fun SpeakingPaperSection(
    paper: SpeakingPaper,
    goalId: UUID,
    openTask: String?,
    open: (AppRoute) -> Unit,
    openWeb: (String) -> Unit,
    modifier: Modifier = Modifier,
    title: String? = null,
    from: String? = null,
    pausedAtHub: Boolean = false,
    expandedTask: MutableState<String?> = rememberSaveable(goalId, openTask) { mutableStateOf(openTask) },
) {
    val paused = pausedAtHub || paper.access == SpeakingPaper.Access.CALLS_PAUSED
    val openCall = { id: UUID -> open(AppRoute.Conversation(id.toString(), from = from)) }
    Column(modifier) {
        Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            SectionHeader(title ?: stringResource(R.string.speaking_section), detail = if (title == null) paper.title else null)
            if (paused && !pausedAtHub && paper.tasks.none { it.key == expandedTask.value }) CallsPaused()
        }
        paper.tasks.forEachIndexed { index, task ->
            if (index > 0) HorizontalDivider()
            TaskRow(
                task = task,
                paper = paper,
                openAtFirst = task.key == openTask,
                open = task.key == expandedTask.value,
                toggle = { expandedTask.value = task.key.takeUnless { expandedTask.value == it } },
                paused = paused,
                onStart = { open(AppRoute.Call("examSpeaking", goalId.toString(), task = task.key, from = from)) },
                onLastResult = openCall,
            )
        }
        val official = stringResource(R.string.speaking_official_format)
        LinkText(
            buildAnnotatedString {
                withLink(
                    LinkAnnotation.Clickable(
                        tag = "official-format",
                        styles = TextLinkStyles(SpanStyle(fontWeight = FontWeight.Medium)),
                    ) { openWeb(paper.source) },
                ) { append(official) }
            },
            Modifier.padding(top = 16.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

/** Main's paused-calls notice, the same for everyone. */
@Composable
internal fun CallsPaused(modifier: Modifier = Modifier) {
    OutlinedCard(modifier.fillMaxWidth()) {
        Row(Modifier.padding(NOTICE_PADDING), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(painterResource(R.drawable.ic_call_end), contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.conversation_paused_title), style = MaterialTheme.typography.titleSmall)
                Text(
                    stringResource(R.string.conversation_paused),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

@Composable
private fun TaskRow(
    task: SpeakingPaperTask,
    paper: SpeakingPaper,
    openAtFirst: Boolean,
    open: Boolean,
    toggle: () -> Unit,
    paused: Boolean,
    onStart: () -> Unit,
    onLastResult: (UUID) -> Unit,
) {
    val locale = currentLocale()
    val requester = remember { BringIntoViewRequester() }
    LaunchedEffect(openAtFirst) { if (openAtFirst) requester.bringIntoView() }
    val level = paper.level.value
    val prep =
        when {
            task.prepMinutes <= 0 -> {
                null
            }

            task.prepShared != null -> {
                val shared = requireNotNull(task.prepShared)
                stringResource(
                    R.string.speaking_prep_shared,
                    formatDuration((shared.minutes * 60).roundToLong(), locale),
                    spokenList(shared.tasks.map { it.toString() }, locale),
                )
            }

            else -> {
                stringResource(R.string.speaking_prep, formatDuration((task.prepMinutes * 60).roundToLong(), locale))
            }
        }
    val lastTry =
        task.lastTry?.let {
            when {
                it.rated == 0L -> stringResource(R.string.speaking_last_none)
                paper.level == SpeakingPaper.Level.UNKNOWN_DEFAULT_OPEN_API -> null
                it.atLevel > 0 -> stringResource(R.string.speaking_last_at, it.atLevel.toString(), it.rated.toString(), level)
                it.nearLevel > 0 -> stringResource(R.string.speaking_last_near, it.nearLevel.toString(), it.rated.toString(), level)
                else -> stringResource(R.string.speaking_last_below, level)
            }
        }
    val asks = taskActivity(task.activity, task.name)
    ListRow(
        headline = { if (asks == task.name) Text(inLanguage(asks, paper.language)) else Text(asks) },
        modifier = Modifier.bringIntoViewRequester(requester).bleed(LIST_ITEM_INSET),
        onClick = toggle,
        expanded = open,
        leading = { RoleMark(task.role == SpeakingPaperTask.Role.PARTNER) },
        meta = { Text(taskMinutes(task.minutes.min, task.minutes.max), style = MaterialTheme.typography.bodyMedium) },
        supporting = {
            Text(taskRoleLabel(task.role == SpeakingPaperTask.Role.PARTNER))
        },
    )
    if (open) {
        Column(
            Modifier.padding(start = listRowWordsStart() - LIST_ITEM_INSET, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            prep?.let { TaskFact(R.drawable.ic_timer, it) }
            lastTry?.let { TaskFact(R.drawable.ic_history, it) }
            Text(
                stringResource(R.string.speaking_rated_on, spokenList(task.criteria.map { criterionGloss(it.key, it.name) }, locale)),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            val lastResult: (@Composable () -> Unit)? =
                task.lastTry?.let { last ->
                    {
                        OutlinedButton(
                            onClick = { onLastResult(last.conversationId) },
                            size = ButtonSize.Small,
                        ) { Text(stringResource(R.string.speaking_last_result)) }
                    }
                }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (paused) {
                    CallsPaused()
                } else {
                    OutlinedButton(onClick = onStart, size = ButtonSize.Small) {
                        Text(stringResource(R.string.speaking_start_task))
                    }
                }
                lastResult?.invoke()
            }
        }
    }
}

@Composable
private fun TaskFact(
    icon: Int,
    text: String,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.padding(top = 2.dp).size(16.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
internal fun RoleMark(partner: Boolean) = MarkIcon(if (partner) R.drawable.ic_group else R.drawable.ic_person)

@Composable
fun callTimeLeft(seconds: Long): String =
    stringResource(R.string.conversation_left, formatDuration(seconds, currentLocale(), wholeMinutes = true))

@Composable
fun SpeakingPracticeRow(
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    seconds: Long? = null,
) {
    ListRow(
        headline = { Text(stringResource(R.string.navigation_speaking)) },
        modifier = modifier,
        onClick = onOpen,
        leading = { MarkIcon(R.drawable.ic_mic) },
        meta = seconds?.let { { Text(callTimeLeft(it), style = MaterialTheme.typography.bodyMedium) } },
    )
}
