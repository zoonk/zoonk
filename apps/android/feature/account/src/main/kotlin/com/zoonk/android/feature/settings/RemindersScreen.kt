package com.zoonk.android.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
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
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TimeOfDayDialog
import com.zoonk.android.ui.components.WeekdayMarks
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.planWeekday
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.api.models.StudyReminder
import kotlinx.coroutines.launch
import java.time.LocalTime
import java.time.ZoneId

/** A switch shows what it was flipped to while the change saves, and turns back if it doesn't. */
class RemindersViewModel(
    private val reminders: StudyReminderStore,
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
 * Main's Settings > Reminders: the time in the learner's zone, email and push to one phone. Android's notification permission and the reminders channel are read
 * live, so a phone that can't show them says so.
 */
@Composable
fun RemindersScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val state by app.reminders.reminder.collectShown()
    val viewModel = viewModel { RemindersViewModel(app.reminders) }
    VisitOf(viewModel.visit)
    ActOn(viewModel.saveFailed) { app.snackbars.show(R.string.reminders_save_failed) }
    val scope = rememberCoroutineScope()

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
                verticalArrangement = Arrangement.spacedBy(28.dp),
            ) {
                PageTitleRow(stringResource(R.string.reminders_title), Modifier.padding(horizontal = LIST_ITEM_INSET))

                when (val shown = state) {
                    is LoadState.Loaded -> {
                        ReminderSettings(shown.value, app.reminders.isThisPhone(shown.value), studyDays(app), viewModel, navigator)
                    }

                    is LoadState.Failed -> {
                        LoadFailedMessage(onRetry = { scope.launch { app.reminders.reminder.refresh() } })
                    }

                    LoadState.Loading -> {
                        CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
                    }

                    LoadState.Idle, LoadState.Empty -> {}
                }
            }
        }
    }
}

/** The active goal's study days from its plan, Sunday first as the plan counts them; null until there's a plan. */
@Composable
private fun studyDays(app: AppContainer): List<Int>? {
    val summary by app.learnerSummary.summary.collectShown()
    val goalId = summary.value?.activeGoalId ?: return null
    val plan by remember(goalId) { app.plans.plan[goalId] }.collectShown()
    return plan.value
        ?.plan
        ?.schedule
        ?.weekdayMinutes
        ?.map(Number::toInt)
}

@Composable
private fun ReminderSettings(
    reminder: StudyReminder,
    thisPhone: Boolean,
    studyDays: List<Int>?,
    viewModel: RemindersViewModel,
    navigator: AppNavigator,
) {
    var picking by rememberSaveable { mutableStateOf(false) }
    val off = !((viewModel.email ?: reminder.email.on) || (viewModel.push ?: reminder.push.on))

    Column {
        EmailRow(reminder, viewModel, navigator)
        PushRows(reminder, thisPhone, viewModel)
    }

    Column(
        Modifier
            .padding(horizontal = LIST_ITEM_INSET)
            .alpha(if (off) OFF_ALPHA else 1f),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        TimeReadout(reminder, enabled = !off, onChange = { picking = true })
        studyDays?.let { days -> StudyDays(days) { navigator.open(AppRoute.Plan(focus = ADJUST_FOCUS)) } }
    }

    if (reminder.quiet) {
        Row(
            Modifier
                .padding(horizontal = LIST_ITEM_INSET)
                .fillMaxWidth()
                .clip(MaterialTheme.shapes.large)
                .background(MaterialTheme.colorScheme.surfaceVariant)
                .padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            MarkIcon(R.drawable.ic_pause, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(stringResource(R.string.reminders_quiet), style = MaterialTheme.typography.bodyMedium)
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

/** Main's `ReminderTimeReadout`: the time large and Change; the zone under it only when it isn't the phone's own. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TimeReadout(
    reminder: StudyReminder,
    enabled: Boolean,
    onChange: () -> Unit,
) {
    val time = reminderTime(reminder.time)
    val timeLabel = stringResource(R.string.reminders_time)

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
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
                style = MaterialTheme.typography.displayLarge.copy(fontSize = TIME_SIZE, lineHeight = TIME_SIZE),
            )
            OutlinedButton(
                onClick = onChange,
                enabled = enabled,
                modifier = Modifier.padding(bottom = 8.dp),
                leadingIcon = { ButtonIcon(R.drawable.ic_schedule) },
            ) {
                Text(stringResource(R.string.reminders_change))
            }
        }
        reminder.timeZone.takeUnless { it == ZoneId.systemDefault().id }?.let { zone ->
            Text(reminderZone(zone), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

/** Main's `StudyDayMarks`: the plan's week as seven marks under "Study days", opening the plan's Adjust sheet to change them. */
@Composable
private fun StudyDays(
    weekdayMinutes: List<Int>,
    onOpen: () -> Unit,
) {
    val names = weekdayNames(currentLocale())
    val studied =
        listOf(1, 2, 3, 4, 5, 6, 0)
            .filter { weekdayMinutes.getOrElse(it) { 0 } > 0 }
            .joinToString(", ") { names.full.getValue(planWeekday(it)) }
    val label = stringResource(R.string.reminders_study_days_open, studied)

    Column(
        Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .clickable(role = Role.Button, onClick = onOpen)
            .clearAndSetSemantics {
                contentDescription = label
                role = Role.Button
            },
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            stringResource(R.string.reminders_study_days_label),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
        WeekdayMarks(isOn = { weekdayMinutes.getOrElse(it) { 0 } > 0 })
    }
}

private const val OFF_ALPHA = 0.4f
private const val ADJUST_FOCUS = "adjust"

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
            supporting = { Text(stringResource(R.string.reminders_email_needs_account)) },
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

private val TIME_SIZE = 60.sp

private val CLOCK_FIGURE = Regex("""\d+[:.]\d+""")
