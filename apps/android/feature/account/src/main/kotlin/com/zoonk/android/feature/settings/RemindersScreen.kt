package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.hasContent
import com.zoonk.android.data.value
import com.zoonk.android.feature.newsletter.NewsletterStore
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.android.feature.reminders.nearestQuarterHour
import com.zoonk.android.feature.reminders.openNotificationSettings
import com.zoonk.android.feature.reminders.rememberCanShowReminders
import com.zoonk.android.feature.reminders.rememberReminderPermission
import com.zoonk.android.feature.reminders.reminderTime
import com.zoonk.android.feature.reminders.reminderZone
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NOTICE_PADDING
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TimeOfDayDialog
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.scaffold.PAGE_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.api.models.StudyReminder
import kotlinx.coroutines.launch
import java.time.LocalTime
import java.time.ZoneId

/** A switch shows what it was flipped to while the change saves, and turns back if it doesn't. */
class RemindersViewModel(
    private val reminders: StudyReminderStore,
    private val newsletter: NewsletterStore,
) : ViewModel() {
    val visit = Visit()

    /** A change that didn't save on this visit, which the page says in the app's snackbars. */
    val saveFailed = visit.outcome<Unit>()

    var email by mutableStateOf<Boolean?>(null)
        private set

    var push by mutableStateOf<Boolean?>(null)
        private set

    var movingPhone by mutableStateOf(false)
        private set

    /** Android refused notifications when this page asked. */
    var blocked by mutableStateOf(false)
        private set

    fun setTime(time: LocalTime) = save({}) { reminders.update(time = time.nearestQuarterHour().toString()) }

    fun setEmail(on: Boolean) {
        email = on
        save({ email = null }) { reminders.update(emailOn = on) }
    }

    private var askedBy: AuthenticatedSession? = null

    /** The learner tapped to turn push on or use this device: what follows writes for them only. */
    fun asked() {
        askedBy = reminders.learner
    }

    /** Push goes back on for the device the row names; with none chosen yet, this one is set up first. */
    fun turnOnPush(setUp: Boolean) {
        blocked = false
        push = true
        save({ push = null }) { if (setUp) reminders.turnOnPush(learner = askedBy) else reminders.update(pushOn = true, learner = askedBy) }
    }

    fun turnOffPush() {
        push = false
        save({ push = null }) { reminders.update(pushOn = false) }
    }

    fun useThisPhone() {
        blocked = false
        movingPhone = true
        save({ movingPhone = false }) { reminders.useThisPhone(askedBy) }
    }

    fun blocked() {
        blocked = true
    }

    fun setNewsletter(on: Boolean) {
        val started = visit.number
        viewModelScope.launch { if (!newsletter.set(on)) saveFailed.send(started, Unit) }
    }

    private fun save(
        settle: () -> Unit,
        write: suspend () -> MutationResult<*>,
    ) {
        val started = visit.number
        viewModelScope.launch {
            if (write() is MutationResult.Failed) saveFailed.send(started, Unit)
            settle()
        }
    }
}

/**
 * Main's Settings > Reminders: the time in the learner's zone, email and push to one phone, then the newsletter for an account
 * with a verified address. Android's notification permission and the reminders channel are read live, so a phone that can't
 * show them says so.
 */
@Composable
fun RemindersScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val state by app.reminders.reminder.collectShown()
    val newsletter by app.newsletter.subscribed.collectShown()
    val viewModel = viewModel { RemindersViewModel(app.reminders, app.newsletter) }
    VisitOf(viewModel.visit)
    ActOn(viewModel.saveFailed) { app.snackbars.show(R.string.reminders_save_failed) }
    val scope = rememberCoroutineScope()

    ResourceScaffold(
        state = pageState(state, newsletter),
        onBack = { navigator.back() },
        onRetry = {
            scope.launch { app.reminders.reminder.refresh() }
            scope.launch { app.newsletter.subscribed.refresh() }
        },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { value ->
        PageScaffold(onBack = {
            navigator.back()
        }, title = { Text(stringResource(R.string.reminders_title)) }, columnWidth = SETTINGS_COLUMN_WIDTH) { padding ->
            Box(
                modifier =
                    Modifier
                        .fillMaxSize()
                        .padding(padding)
                        .verticalScroll(rememberScrollState()),
                contentAlignment = Alignment.TopCenter,
            ) {
                Column(
                    modifier =
                        Modifier.settingsColumn(),
                    verticalArrangement = Arrangement.spacedBy(PAGE_GAP),
                ) {
                    PageTitleRow(stringResource(R.string.reminders_title), Modifier.padding(horizontal = LIST_ITEM_INSET))
                    ReminderSettings(value, app.reminders.isThisPhone(value), viewModel, navigator)
                    newsletter.value?.let { subscribed ->
                        SwitchRow(
                            title = stringResource(R.string.reminders_newsletter),
                            description = value.email.address,
                            checked = subscribed,
                            onCheckedChange = viewModel::setNewsletter,
                        )
                    }
                }
            }
        }
    }
}

/** The newsletter's switch comes with the page, never after it; only a guest's or an unverified account's empty answer leaves it out. */
private fun pageState(
    reminder: LoadState<StudyReminder>,
    newsletter: LoadState<Boolean>,
): LoadState<StudyReminder> =
    if (reminder !is LoadState.Loaded || newsletter.hasContent) {
        reminder
    } else if (newsletter is LoadState.Failed) {
        newsletter
    } else {
        LoadState.Loading
    }

@Composable
private fun ReminderSettings(
    reminder: StudyReminder,
    thisPhone: Boolean,
    viewModel: RemindersViewModel,
    navigator: AppNavigator,
) {
    var picking by rememberSaveable { mutableStateOf(false) }
    val canChange = (viewModel.email ?: reminder.email.on) || (viewModel.push ?: reminder.push.on)

    Column {
        EmailRow(reminder, viewModel, navigator)
        PushRows(reminder, thisPhone, viewModel)
    }

    TimeReadout(reminder, canChange = canChange, onChange = { picking = true })

    if (reminder.quiet) {
        OutlinedCard(Modifier.padding(horizontal = LIST_ITEM_INSET).fillMaxWidth()) {
            Row(
                Modifier.padding(NOTICE_PADDING),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                MarkIcon(R.drawable.ic_pause, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(stringResource(R.string.reminders_quiet), style = MaterialTheme.typography.bodyMedium)
            }
        }
    }

    if (picking) {
        TimeOfDayDialog(
            initial = LocalTime.parse(reminder.time),
            title = stringResource(R.string.reminders_time_title),
            confirmLabel = stringResource(R.string.reminders_save),
            dismissLabel = stringResource(R.string.reminders_cancel),
            onPick = viewModel::setTime,
            onDismiss = { picking = false },
        )
    }
}

/**
 * Main's `ReminderTimeReadout`: the time large and Change; the zone under it only when it isn't the phone's own and a reminder
 * has somewhere to go, since nothing goes to a guest without a phone.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TimeReadout(
    reminder: StudyReminder,
    canChange: Boolean,
    onChange: () -> Unit,
) {
    val time = reminderTime(reminder.time)
    val timeLabel = stringResource(R.string.reminders_time)

    Column(Modifier.padding(horizontal = LIST_ITEM_INSET), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.Bottom,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Readout(
                time,
                strong = CLOCK_FIGURE.find(time)?.value.orEmpty(),
                modifier = Modifier.semantics { contentDescription = "$timeLabel $time" },
                style =
                    MaterialTheme.typography.displayMedium.copy(
                        color = if (canChange) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    ),
            )
            if (canChange) {
                OutlinedButton(
                    onClick = onChange,
                    modifier = Modifier.padding(bottom = 8.dp),
                    leadingIcon = { ButtonIcon(R.drawable.ic_schedule) },
                ) {
                    Text(stringResource(R.string.reminders_change))
                }
            }
        }
        Text(
            stringResource(R.string.reminders_every_day),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        val namesZone = reminder.email.address != null || reminder.push.phone != null
        reminder.timeZone.takeIf { namesZone && it != ZoneId.systemDefault().id }?.let { zone ->
            Text(reminderZone(zone), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

/** A guest has no address to email yet. */
@Composable
private fun EmailRow(
    reminder: StudyReminder,
    viewModel: RemindersViewModel,
    navigator: AppNavigator,
) {
    val address = reminder.email.address
    if (address == null) {
        ListRow(
            headline = { Text(stringResource(R.string.reminders_email)) },
            supporting = listRowDescription(stringResource(R.string.reminders_email_needs_account)),
            onClick = { navigator.open(AppRoute.Login) },
        )
        return
    }

    SwitchRow(
        title = stringResource(R.string.reminders_email),
        description = address,
        checked = viewModel.email ?: reminder.email.on,
        onCheckedChange = viewModel::setEmail,
    )
}

/**
 * The switch acts on the device it names: another device's push only goes on or off, and this one asks
 * Android first. Another device can take over with "Use this device", and a blocked one says so.
 */
@Composable
private fun PushRows(
    reminder: StudyReminder,
    thisPhone: Boolean,
    viewModel: RemindersViewModel,
) {
    val context = LocalContext.current
    val canShow = rememberCanShowReminders()
    val phone = reminder.push.phone
    val turnOn = rememberReminderPermission { allowed -> if (allowed) viewModel.turnOnPush(setUp = phone == null) else viewModel.blocked() }
    val move = rememberReminderPermission { allowed -> if (allowed) viewModel.useThisPhone() else viewModel.blocked() }
    val on = viewModel.push ?: reminder.push.on

    SwitchRow(
        title = stringResource(R.string.reminders_push),
        description = phone?.let { if (thisPhone) factsLine(it.label, stringResource(R.string.reminders_this_device)) else it.label },
        checked = on,
        onCheckedChange = {
            viewModel.asked()
            when {
                !it -> viewModel.turnOffPush()
                phone != null && !thisPhone -> viewModel.turnOnPush(setUp = false)
                else -> turnOn()
            }
        },
    )

    if (phone != null && !thisPhone) {
        ListRow(
            headline = { Text(stringResource(R.string.reminders_use_this_device)) },
            onClick = {
                viewModel.asked()
                move()
            },
            busy = viewModel.movingPhone,
            chevron = false,
        )
    }

    if (!canShow && (viewModel.blocked || (on && thisPhone))) {
        ListRow(
            headline = {
                Text(
                    stringResource(R.string.reminders_notifications_off),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            },
            leading = { MarkIcon(R.drawable.ic_notifications_off) },
            trailing = {
                OutlinedButton(onClick = context::openNotificationSettings, size = ButtonSize.Small) {
                    Text(stringResource(R.string.reminders_open_settings))
                }
            },
        )
    }
}

private val CLOCK_FIGURE = Regex("""\d+[:.]\d+""")
