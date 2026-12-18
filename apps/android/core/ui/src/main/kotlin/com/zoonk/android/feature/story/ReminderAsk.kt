package com.zoonk.android.feature.story

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.android.feature.reminders.nearestQuarterHour
import com.zoonk.android.feature.reminders.openNotificationSettings
import com.zoonk.android.feature.reminders.rememberCanShowReminders
import com.zoonk.android.feature.reminders.rememberReminderPermission
import com.zoonk.android.feature.reminders.reminderTime
import com.zoonk.android.feature.reminders.reminderZone
import com.zoonk.android.feature.today.daysThisWeek
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageReadout
import com.zoonk.android.ui.components.StageReadouts
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.components.TimeOfDayDialog
import com.zoonk.android.ui.components.stageFigure
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.theme.ZoonkRadius
import kotlinx.coroutines.launch
import java.time.LocalTime
import java.util.TimeZone

/** The daily reminder's ask while the learner hasn't answered it. */
@Stable
internal class ReminderAsk(
    val time: String,
    val timeZone: String,
    val onEditTime: () -> Unit,
    val choice: BeatChoice,
)

internal class ReminderAskViewModel(
    private val reminders: StudyReminderStore,
) : ViewModel() {
    private var saving by mutableStateOf(false)
    private var seen = false
    private var askedBy: AuthenticatedSession? = null

    /** Android won't show Zoonk's notifications. */
    var blocked by mutableStateOf(false)
        private set

    val visit =
        Visit {
            saving = false
            blocked = false
        }
    val saved = visit.outcome<Unit>()
    private val failure = visit.outcome<Unit>()
    val failed: Boolean get() = failure.value != null
    val busy: Boolean get() = saving || saved.value != null

    /** Seeing the ask ends asking, on every device. */
    fun seen() {
        if (seen) return
        seen = true
        viewModelScope.launch { reminders.claimOffer() }
    }

    /** "Remind me" was pressed: what follows writes for this learner only. */
    fun asked() {
        askedBy = reminders.learner
        failure.clear()
    }

    fun answered(
        allowed: Boolean,
        time: String,
    ) {
        blocked = !allowed
        if (!allowed || busy) return
        saving = true
        val started = visit.number
        viewModelScope.launch {
            val result = reminders.turnOnPush(time, askedBy)
            if (started == visit.number) saving = false
            when (result) {
                is MutationResult.Done -> {
                    saved.send(started, Unit)
                }

                is MutationResult.Failed -> {
                    failure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }
}

/** Android's permission dialog shows only after "Remind me"; where it can't show, the button opens Android's settings. */
@Composable
internal fun rememberReminderAsk(
    reminder: StoryReminder,
    reminders: StudyReminderStore,
): ReminderAsk {
    val context = LocalContext.current
    val model = viewModel(key = "story-reminder") { ReminderAskViewModel(reminders) }
    var time by rememberSaveable { mutableStateOf(LocalTime.parse(reminder.time).nearestQuarterHour().toString()) }
    var editing by rememberSaveable { mutableStateOf(false) }
    val canShow = rememberCanShowReminders()
    val request = rememberReminderPermission { allowed -> model.answered(allowed, time) }

    LaunchedEffect(model) { model.seen() }
    LaunchedEffect(canShow, model.blocked) { if (canShow && model.blocked) model.answered(allowed = true, time) }

    if (editing) {
        TimeOfDayDialog(
            initial = LocalTime.parse(time),
            title = stringResource(R.string.reminders_time_title),
            confirmLabel = stringResource(R.string.reminders_save),
            dismissLabel = stringResource(R.string.reminders_cancel),
            onPick = { time = it.nearestQuarterHour().toString() },
            onDismiss = { editing = false },
        )
    }

    return ReminderAsk(
        time = time,
        timeZone = reminder.timeZone,
        onEditTime = { if (!model.busy) editing = true },
        choice =
            BeatChoice(
                label = stringResource(if (model.blocked) R.string.reminders_open_settings else R.string.reminders_remind_me),
                visit = model.visit,
                saved = model.saved,
                busy = model.busy,
                note =
                    when {
                        model.blocked -> ({ BlockedNote() })
                        model.failed -> ({ SuggestionSaveError() })
                        else -> null
                    },
                onAccept = {
                    if (model.blocked) {
                        context.openNotificationSettings()
                    } else {
                        model.asked()
                        request()
                    }
                },
            ),
    )
}

@Composable
private fun BlockedNote() {
    Text(
        stringResource(R.string.reminders_notifications_off),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
internal fun WeekScreen(
    beat: StoryBeat.Week,
    ask: ReminderAsk?,
    reminded: Boolean,
) {
    StageObject { StageWeek(beat.week, bell = ask != null || reminded) }
    if (ask == null) {
        StageTitle(daysThisWeek(beat.week))
        return
    }
    StageTitle(stringResource(R.string.story_reminder_title))
    StageReadouts(1) {
        StageReadout(
            listOfNotNull(
                stringResource(R.string.story_reminder_push),
                ask.timeZone.takeIf { it != TimeZone.getDefault().id }?.let { reminderZone(it) },
            ).factsLine(),
        ) { EditableTime(ask) }
    }
}

@Composable
private fun EditableTime(ask: ReminderAsk) {
    val text = reminderTime(ask.time)
    Row(
        Modifier
            .clip(RoundedCornerShape(ZoonkRadius.lg))
            .clickable(onClickLabel = stringResource(R.string.reminders_change), role = Role.Button, onClick = ask.onEditTime)
            .heightIn(min = 48.dp)
            .padding(horizontal = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Readout(text, strong = CLOCK.find(text)?.value ?: text, style = stageFigure())
        MarkIcon(R.drawable.ic_expand_more, tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** The hour and minute of a written time, without "PM" or "오후". */
private val CLOCK = Regex("""\p{Nd}+\W\p{Nd}+""")
