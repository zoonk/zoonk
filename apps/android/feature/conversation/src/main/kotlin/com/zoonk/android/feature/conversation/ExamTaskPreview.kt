package com.zoonk.android.feature.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.SpeakingPaperTask
import com.zoonk.api.models.SpeakingTaskPreview
import java.util.UUID
import kotlin.math.roundToLong

/** Main's `UnwrittenTask`: an exam task before its card is written. */
internal fun LazyListScope.unwrittenTask(
    speakingTask: SpeakingTaskPreview,
    openResult: (UUID) -> Unit,
) {
    val task = speakingTask.task
    item("task") {
        val asks = taskActivity(task.activity, task.name)
        val style = MaterialTheme.typography.headlineMedium
        if (asks == task.name) {
            Text(inLanguage(asks, speakingTask.language), Modifier.callItem().pageTitle(), style = style)
        } else {
            Text(asks, Modifier.callItem().pageTitle(), style = style)
        }
    }
    item("with") {
        TaskPerson(
            name = taskRoleLabel(task.role),
            detail = null,
            isPartner = task.role == SpeakingPaperTask.Role.PARTNER,
            minutes = taskMinutes(task.minutes.min, task.minutes.max),
            modifier = Modifier.callItem(),
        )
    }
    if (task.prepMinutes > 0) item("prep") { TaskFact(R.drawable.ic_timer, preparation(task), Modifier.callItem()) }
    if (task.criteria.isNotEmpty()) {
        item("rated") {
            val criteria = task.criteria.map { criterionGloss(it.key, it.name) }
            Text(
                stringResource(R.string.speaking_rated_on, formatList(criteria, currentLocale())),
                Modifier.callItem(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
    lastTry(speakingTask, openResult)
}

/** How the learner's last try went, with the way back to its result. */
internal fun LazyListScope.lastTry(
    speakingTask: SpeakingTaskPreview,
    openResult: (UUID) -> Unit,
) {
    val last = speakingTask.task.lastTry ?: return
    if (last.rated > 0 && speakingTask.level == SpeakingTaskPreview.Level.UNKNOWN_DEFAULT_OPEN_API) return
    item("last-try") {
        ListRow(
            headline = { Text(lastTryWords(last.atLevel, last.nearLevel, last.rated, speakingTask.level.value)) },
            modifier = Modifier.callItem().bleed(LIST_ITEM_INSET),
            leading = { MarkIcon(R.drawable.ic_history) },
            onClick = { openResult(last.conversationId) },
        )
    }
}

@Composable
private fun lastTryWords(
    atLevel: Long,
    nearLevel: Long,
    rated: Long,
    level: String,
): String =
    when {
        rated == 0L -> stringResource(R.string.speaking_last_none)
        atLevel > 0 -> stringResource(R.string.speaking_last_at, atLevel.toString(), rated.toString(), level)
        nearLevel > 0 -> stringResource(R.string.speaking_last_near, nearLevel.toString(), rated.toString(), level)
        else -> stringResource(R.string.speaking_last_below, level)
    }

@Composable
private fun preparation(task: SpeakingPaperTask): String {
    val locale = currentLocale()
    val shared = task.prepShared
    return if (shared == null) {
        stringResource(R.string.speaking_prep, formatDuration((task.prepMinutes * 60).roundToLong(), locale))
    } else {
        stringResource(
            R.string.speaking_prep_shared,
            formatDuration((shared.minutes * 60).roundToLong(), locale),
            formatList(shared.tasks.map { it.toString() }, locale),
        )
    }
}

/** Whom an exam's task is with, unless that's newer than the build, and how long it takes. */
@Composable
internal fun TaskPerson(
    name: String?,
    detail: String?,
    isPartner: Boolean,
    minutes: String,
    modifier: Modifier = Modifier,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (name != null) {
            CharacterRow(name, detail, Modifier.weight(1f)) {
                MarkDisc(
                    if (isPartner) R.drawable.ic_group else R.drawable.ic_person_check,
                    MaterialTheme.colorScheme.secondaryContainer,
                )
            }
        }
        Text(
            minutes,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
        )
    }
}

@Composable
private fun TaskFact(
    @DrawableRes icon: Int,
    text: String,
    modifier: Modifier = Modifier,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.padding(top = 2.dp).size(16.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}
