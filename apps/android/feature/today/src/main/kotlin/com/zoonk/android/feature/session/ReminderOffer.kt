package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onVisibilityChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.android.feature.reminders.nearestQuarterHour
import com.zoonk.android.feature.reminders.openNotificationSettings
import com.zoonk.android.feature.reminders.rememberCanShowReminders
import com.zoonk.android.feature.reminders.rememberReminderPermission
import com.zoonk.android.feature.reminders.reminderTime
import com.zoonk.android.feature.reminders.reminderZone
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TimeOfDayDialog
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.StudyReminderOffer
import kotlinx.coroutines.launch
import java.time.LocalTime
import java.util.TimeZone

enum class OfferStep { Claiming, Asking, Blocked, PushOn, EmailOn, Gone }

/** The study reminder offered once, on the day's summary, where the learner is done for the day. */
class ReminderOfferViewModel(
    private val reminders: StudyReminderStore,
    time: String,
) : ViewModel() {
    /** The summary's visit: a choice that didn't save says so only on it. */
    val visit = Visit()

    var time by mutableStateOf(LocalTime.parse(time).nearestQuarterHour().toString())
        private set

    var step by mutableStateOf(OfferStep.Claiming)
        private set

    var saving by mutableStateOf(false)
        private set

    private val failure = visit.outcome<Unit>()

    /** The learner's choice didn't save, on this visit. */
    val failed get() = failure.value != null

    private var claimed = false

    /**
     * Seeing it ends asking, wherever it was seen first. Its choices show only once this showing
     * claimed it, so a "No thanks" can't be lost to a claim that didn't save.
     */
    fun seen() {
        if (claimed) return
        claimed = true
        viewModelScope.launch {
            val claim = reminders.claimOffer()
            step = if ((claim as? MutationResult.Done)?.value == true) OfferStep.Asking else OfferStep.Gone
        }
    }

    /** A time picked while it's off is only what turning it on saves. */
    fun pick(time: LocalTime) {
        this.time = time.nearestQuarterHour().toString()
        if (isOn) save(step) { reminders.update(time = this.time) }
    }

    val isOn get() = step == OfferStep.PushOn || step == OfferStep.EmailOn

    fun turnOff() {
        val off =
            if (step ==
                OfferStep.EmailOn
            ) {
                suspend { reminders.update(emailOn = false) }
            } else {
                suspend { reminders.update(pushOn = false) }
            }
        save(OfferStep.Asking, off)
    }

    /** Android won't show notifications. */
    fun blocked() {
        step = OfferStep.Blocked
    }

    private var askedBy: AuthenticatedSession? = null

    /** "Remind me" was tapped: what follows writes for this learner only. */
    fun asked() {
        askedBy = reminders.learner
    }

    fun turnOnPush() {
        step = OfferStep.Asking
        save(OfferStep.PushOn) { reminders.turnOnPush(time, askedBy) }
    }

    fun email() = save(OfferStep.EmailOn) { reminders.update(time = time, emailOn = true) }

    private fun save(
        done: OfferStep,
        write: suspend () -> MutationResult<*>,
    ) {
        if (saving) return
        saving = true
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (write()) {
                is MutationResult.Done -> {
                    step = done
                }

                is MutationResult.Failed -> {
                    failure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            saving = false
        }
    }
}

/**
 * The study reminder as one row on the day's Tomorrow screen: its time and a switch, answered where the day ends. Turning it
 * on asks Android for notifications only then; while Android refuses, the learner can open its settings or, with an
 * account, get email instead. Nothing shows until this showing claimed the offer.
 */
@Composable
fun ReminderRow(
    app: AppContainer,
    offer: StudyReminderOffer,
) {
    val viewModel = viewModel(key = "reminder-offer") { ReminderOfferViewModel(app.reminders, offer.time) }
    VisitOf(viewModel.visit)
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val hasAccount = (session as? SessionState.SignedIn)?.isGuest == false
    val canShow = rememberCanShowReminders()
    val ask = rememberReminderPermission { allowed -> if (allowed) viewModel.turnOnPush() else viewModel.blocked() }
    var picking by rememberSaveable { mutableStateOf(false) }
    val time = reminderTime(viewModel.time)
    val otherZone = offer.timeZone.takeIf { it != TimeZone.getDefault().id }?.let { reminderZone(it) }

    LaunchedEffect(Unit) { viewModel.seen() }
    // Back from Android's settings with notifications on: the learner already turned it on.
    LaunchedEffect(canShow, viewModel.step) { if (canShow && viewModel.step == OfferStep.Blocked) viewModel.turnOnPush() }

    if (viewModel.step == OfferStep.Claiming || viewModel.step == OfferStep.Gone) return

    val turn = { on: Boolean ->
        if (on) {
            viewModel.asked()
            ask()
        } else {
            viewModel.turnOff()
        }
    }

    Column(Modifier.fillMaxWidth()) {
        HorizontalDivider()
        ListRow(
            headline = { Text(stringResource(R.string.reminders_remind_me)) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading = { Icon(painterResource(R.drawable.ic_notifications), null, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
            supporting = { Text(otherZone ?: stringResource(R.string.reminders_row_detail)) },
            trailing = {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    TextButton(onClick = { picking = true }, enabled = !viewModel.saving) { Text(time) }
                    Switch(checked = viewModel.isOn, onCheckedChange = turn, enabled = !viewModel.saving)
                }
            },
        )
        HorizontalDivider()
        if (viewModel.step == OfferStep.Blocked) {
            val context = LocalContext.current
            Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OfferNote(R.drawable.ic_notifications_off, stringResource(R.string.reminders_notifications_off))
                OfferActions {
                    OutlinedButton(onClick = context::openNotificationSettings) { Text(stringResource(R.string.reminders_open_settings)) }
                    if (hasAccount) {
                        TextButton(onClick = viewModel::email, busy = viewModel.saving) {
                            Text(stringResource(R.string.reminders_email_instead))
                        }
                    }
                }
            }
        }
        Failure(viewModel.failed)
    }

    if (picking) {
        TimeOfDayDialog(
            initial = LocalTime.parse(viewModel.time),
            title = stringResource(R.string.reminders_time_title),
            confirmLabel = stringResource(R.string.reminders_save),
            dismissLabel = stringResource(R.string.reminders_cancel),
            onPick = viewModel::pick,
            onDismiss = { picking = false },
        )
    }
}

@Composable
private fun OfferNote(
    icon: Int,
    text: String,
) {
    Row(
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(20.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun Failure(failed: Boolean) {
    if (!failed) return
    Text(
        stringResource(R.string.reminders_save_failed),
        Modifier.padding(top = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun OfferActions(content: @Composable () -> Unit) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) { content() }
}
