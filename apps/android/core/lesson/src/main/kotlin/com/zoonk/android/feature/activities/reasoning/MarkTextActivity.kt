package com.zoonk.android.feature.activities.reasoning

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.PracticeReading
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.activities.selectionIds
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentMarkTextValue as MarkText
import com.zoonk.api.models.PlayableLibraryStepActivityContentMarkTextFields as Fields
import com.zoonk.api.models.PlayableLibraryStepActivityContentMarkTextFieldsPassagesInner as Passage

private val Fields.targets get() = passages.filter { it.target != null }

private fun Fields.progress(ids: List<String>): PracticeReading {
    val marked = ids.toSet()
    val hits = targets.count { it.id in marked }
    val wrong = ids.size - hits
    val valid = marked.size == ids.size && passages.count { it.id in marked } == ids.size
    return PracticeReading(valid && ids.size == targets.size, (targets.size - hits + wrong).toDouble())
}

val markTextRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { MarkTextActivity(it) },
        explain = ActivityExplain { MarkResults((it.content as MarkText).value.fields, it.answer.selectionIds.orEmpty()) },
        practice =
            PracticeTool(
                read = { task, answer -> (task.content as MarkText).value.fields.progress(answer.selectionIds.orEmpty()) },
            ),
    )

@Composable
private fun MarkTextActivity(props: ActivityProps) {
    val fields = (props.content as MarkText).value.fields
    val marked = props.answer.selectionIds.orEmpty()
    val targets = fields.targets
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val style = MaterialTheme.typography.bodyLarge
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (fields.title != null || fields.author != null) {
            Column {
                fields.title?.let { Text(it, fontWeight = FontWeight.Medium, style = style) }
                fields.author?.let { Text(it, color = muted, style = MaterialTheme.typography.bodyMedium) }
            }
        }
        if (props.preview) {
            Text(fields.excerpt, style = style.copy(lineHeight = style.fontSize * 1.9f))
            return@Column
        }
        MarkedExcerpt(
            fields.excerpt,
            fields.passages.map { ExcerptPassage(it.id, it.text, it.occurrence ?: 1, it.target != null) },
            marked,
            props.isChecked,
            false,
        ) { id ->
            val next =
                when {
                    id in marked -> marked - id
                    targets.size == 1 -> listOf(id)
                    else -> marked + id
                }
            props.onAnswerChange(next.takeIf { it.isNotEmpty() }?.let(::selectionAnswer))
        }
        if (props.showsDebrief) {
            MarkResults(fields, marked)
        } else if (targets.size > 1) {
            val locale = currentLocale()
            Text(
                listOf(marked.size, targets.size).joinToString(" / ") { formatNumber(it.toDouble(), locale) },
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                color = if (marked.size > targets.size) MaterialTheme.zoonk.destructive else muted,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun MarkResults(
    fields: Fields,
    marked: List<String>,
) {
    val missedOrFound =
        fields.targets
            .groupBy { it.target?.side }
            .values
            .flatten()
    val extras = fields.passages.filter { it.target == null && it.id in marked }
    Column {
        (missedOrFound + extras).forEachIndexed { index, item ->
            if (index > 0) HorizontalDivider()
            MarkResult(item, item.id in marked)
        }
    }
}

@Composable
private fun MarkResult(
    item: Passage,
    picked: Boolean,
) {
    val target = item.target
    val wrong = target == null
    val icon =
        when {
            wrong -> R.drawable.ic_close
            picked -> R.drawable.ic_check
            else -> R.drawable.ic_remove
        }
    val status =
        when {
            wrong -> stringResource(R.string.activities_reasoning_source_wrong_mark)
            !picked -> stringResource(R.string.activities_reasoning_source_missed)
            else -> null
        }
    val word: @Composable (Modifier) -> Unit = { modifier ->
        Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                painterResource(icon),
                if (status == null) stringResource(R.string.player_correction_right) else null,
                Modifier.size(16.dp),
                tint = if (wrong) MaterialTheme.zoonk.destructive else MaterialTheme.colorScheme.tertiary,
            )
            Column {
                Text(item.text, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                target?.side?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
    val reason = factsLine(status, target?.reason)
    val row = Modifier.fillMaxWidth().padding(vertical = 8.dp).semantics(mergeDescendants = true) {}
    if (LocalDensity.current.fontScale > 1.3f) {
        Column(row, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            word(Modifier)
            Text(reason, style = MaterialTheme.typography.bodyMedium)
        }
    } else {
        Row(row, horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            word(Modifier.weight(1f))
            Text(reason, Modifier.weight(2f), style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.End)
        }
    }
}
