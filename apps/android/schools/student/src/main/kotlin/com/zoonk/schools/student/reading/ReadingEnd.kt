package com.zoonk.schools.student.reading

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.centeredTaskColumn
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeReadAloudOutput
import com.zoonk.schools.api.models.SeeReadAloudOutputMonthsInner
import com.zoonk.schools.audio.DeviceVoice
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.study.StudyMenu
import java.time.YearMonth
import java.util.Locale
import com.zoonk.android.R as ZoonkR

/** What a child hears: how fast they read, compared only with themselves, and a few words to say again. */
@Composable
internal fun ReadingEnd(
    task: SeeReadAloudOutput,
    hardWords: List<String>,
    /** In words a minute. Null when the sound wasn't clear enough. */
    pace: Long?,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    onAgain: (() -> Unit)?,
) {
    val growth = remember(task.months, pace) { if (pace == null) emptyList() else growthOf(task.thisMonth, task.months, pace) }
    val before = growth.dropLast(1).lastOrNull()
    val locale = currentLocale()
    TaskScaffold(
        onClose = onClose,
        title = { LessonTitle(task.title) },
        actions = { StudyMenu(navigator) },
        bottomBar = {
            TaskActionBar {
                TaskActions { main ->
                    onAgain?.let { OutlinedButton(onClick = it) { Text(stringResource(R.string.school_read_again)) } }
                    Button(onClick = onClose, modifier = main) { Text(stringResource(ZoonkR.string.player_done)) }
                }
            }
        },
    ) { bars ->
        Column(
            Modifier
                .padding(bars)
                .verticalScroll(rememberBarScrollState())
                .centeredTaskColumn()
                .padding(vertical = 16.dp),
            Arrangement.spacedBy(40.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                val faster = before?.let { stringResource(R.string.school_read_faster, nameOf(it.month, DateStyle.MonthName, locale)) }
                StepTitle(faster ?: stringResource(R.string.school_read_finished))
                if (pace == null) {
                    Text(
                        stringResource(R.string.school_read_not_heard),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyLarge,
                    )
                } else {
                    Column(Modifier.semantics(mergeDescendants = true) {}) {
                        Text(
                            pace.toString(),
                            style =
                                MaterialTheme.typography.displayLarge
                                    .copy(fontWeight = FontWeight.Bold)
                                    .withTabularFigures(),
                        )
                        Text(
                            stringResource(R.string.school_read_words_a_minute),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                }
            }
            if (growth.isNotEmpty()) MonthBars(growth, locale)
            if (hardWords.isNotEmpty()) HardWords(hardWords, Locale.forLanguageTag(task.language))
        }
    }
}

/** The months to draw, today's among them, or none while there's no growth to show: it's never a drop. */
internal fun growthOf(
    month: String,
    months: List<SeeReadAloudOutputMonthsInner>,
    pace: Long,
): List<SeeReadAloudOutputMonthsInner> {
    val earlier = months.filter { it.month != month }
    val before = earlier.lastOrNull()
    return if (before != null && pace > before.pace) earlier + SeeReadAloudOutputMonthsInner(month, pace) else emptyList()
}

/** A month such as `2026-11`, by its name alone. */
private fun nameOf(
    month: String,
    style: DateStyle,
    locale: Locale,
): String = YearMonth.parse(month).atDay(1).let { formatDate(it, locale, style, today = it) }

/** Their own months side by side. */
@Composable
private fun MonthBars(
    months: List<SeeReadAloudOutputMonthsInner>,
    locale: Locale,
) {
    val most = months.maxOf { it.pace }
    Row(Modifier.fillMaxWidth().height(208.dp), Arrangement.spacedBy(12.dp), Alignment.Bottom) {
        months.forEachIndexed { index, one ->
            Column(
                Modifier.weight(1f).semantics(mergeDescendants = true) { stateDescription = one.pace.toString() },
                Arrangement.spacedBy(12.dp, Alignment.Bottom),
                Alignment.CenterHorizontally,
            ) {
                val color =
                    if (index ==
                        months.lastIndex
                    ) {
                        MaterialTheme.colorScheme.tertiary
                    } else {
                        MaterialTheme.colorScheme.surfaceContainerHighest
                    }
                Box(Modifier.weight(1f, fill = false).fillMaxWidth(), Alignment.BottomCenter) {
                    Box(Modifier.fillMaxWidth().fillMaxHeight(one.pace.toFloat() / most).background(color, RoundedCornerShape(12.dp)))
                }
                Text(
                    nameOf(one.month, DateStyle.MonthNameShort, locale),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data,
                )
            }
        }
    }
}

/** The words to say once more, each said by the device. */
@Composable
private fun HardWords(
    words: List<String>,
    locale: Locale,
) {
    val context = LocalContext.current
    val voice = remember { DeviceVoice(context.applicationContext) }
    DisposableEffect(voice) { onDispose(voice::close) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(R.string.school_read_say_again))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            words.forEach { word ->
                val label = stringResource(R.string.school_read_hear, word)
                OutlinedButton(
                    onClick = { voice.say(word, locale) },
                    modifier = Modifier.semantics { contentDescription = label },
                    leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_volume_up) },
                ) { Text(word, style = MaterialTheme.typography.titleMedium) }
            }
        }
    }
}
