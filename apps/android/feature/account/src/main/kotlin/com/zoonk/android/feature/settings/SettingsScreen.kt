package com.zoonk.android.feature.settings

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.SignOutResult
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.account.AccountAvatar
import com.zoonk.android.feature.reminders.reminderTime
import com.zoonk.android.navigation.AccountUnavailableNotice
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.StudyReminder
import kotlinx.coroutines.launch
import java.text.NumberFormat

@Composable
internal fun <T : Any> Resource<T>.accountSetting(session: SessionState): LoadState<T> =
    if (session is SessionState.SignedIn) collectShown().value else LoadState.Idle

/**
 * Main's settings hub: the account, then Preferences, Reminders, About you, Memory and Privacy, then Subscription and Help, and
 * Log out. A guest is offered an account instead of logging out, which would lose their plan.
 */
@Composable
fun SettingsScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = session as? SessionState.SignedIn
    val account = signedIn?.takeUnless { it.isGuest }?.account?.user
    val open = { route: AppRoute -> navigator.openSettingsPage(route) }

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(stringResource(R.string.account_menu_settings)) },
        columnWidth = SETTINGS_COLUMN_WIDTH,
        actions = {
            when {
                session is SessionState.SignedOut -> {
                    TextButton(onClick = { navigator.open(AppRoute.Login) }) { Text(stringResource(R.string.gate_log_in)) }
                }

                signedIn?.isGuest == true -> {
                    TextButton(
                        onClick = { navigator.open(AppRoute.Login) },
                    ) { Text(stringResource(R.string.account_menu_create_account)) }
                }
            }
        },
    ) { padding ->
        val learner = app.learnerSummary.summary.accountSetting(session)
        val reminder = app.reminders.reminder.accountSetting(session)
        val questions = app.profileQuestions.questions.accountSetting(session)
        val memory = app.memory.memory.accountSetting(session)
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
                verticalArrangement = Arrangement.spacedBy(24.dp),
            ) {
                PageTitleRow(stringResource(R.string.account_menu_settings), Modifier.padding(horizontal = LIST_ITEM_INSET))
                if (session == SessionState.Unavailable) {
                    AccountUnavailableNotice(app, Modifier.padding(horizontal = LIST_ITEM_INSET), inBar = false)
                } else if (account != null) {
                    ListRow(
                        headline = {
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                AccountAvatar(account, size = 36.dp)
                                Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                                    Text(account.name.ifBlank { account.email }, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        account.email,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        style = MaterialTheme.typography.bodySmall,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        },
                        modifier = Modifier.semantics { selected = navigator.currentRoute == AppRoute.Profile },
                        highlighted = navigator.currentRoute == AppRoute.Profile,
                        onClick = { open(AppRoute.Profile) },
                    )
                }

                val current = navigator.currentRoute
                val look = learner.value?.buddy?.look()
                val aboutYou = questions.value?.let { countAboutYouAnswers(it) }?.takeIf { it.second > 0 }
                val facts =
                    memory.value
                        ?.facts
                        ?.size
                        ?.takeIf { it > 0 }
                PageGroup(
                    listOf(
                        SettingsPage(
                            stringResource(R.string.settings_preferences),
                            AppRoute.Preferences,
                            current,
                            R.drawable.ic_tune,
                            value = look?.let { { Buddy(it, Modifier.size(28.dp), crop = BuddyCrop.Face) } },
                        ),
                        SettingsPage(
                            stringResource(R.string.reminders_title),
                            AppRoute.Reminders,
                            current,
                            R.drawable.ic_notifications,
                            value = reminder.value?.let { { RemindersValue(it.email.on || it.push.on, it.time) } },
                            spoken = reminder.value?.let { remindersSummary(it) },
                        ),
                        SettingsPage(
                            stringResource(R.string.profile_questions_title),
                            AppRoute.AboutYou,
                            current,
                            R.drawable.ic_person,
                            selected = current == AppRoute.AboutYou || current is AppRoute.ProfileQuestionEdit,
                            value = aboutYou?.let { (answered, total) -> { AboutYouValue(answered, total) } },
                        ),
                        SettingsPage(
                            stringResource(R.string.settings_memory),
                            AppRoute.Memory,
                            current,
                            R.drawable.ic_psychology,
                            value = facts?.let { { Text(formatCount(it), style = MaterialTheme.zoonkType.data) } },
                        ),
                        SettingsPage(stringResource(R.string.settings_privacy), AppRoute.PrivacySettings, current, R.drawable.ic_shield),
                    ).filter { session.isResolved || it.route == AppRoute.Preferences },
                    open,
                )

                val plus = account != null && learner.value?.tier == LearnerSummary.Tier.PLUS
                PageGroup(
                    listOf(
                        SettingsPage(
                            stringResource(R.string.account_menu_subscription),
                            AppRoute.Subscription,
                            current,
                            R.drawable.ic_auto_awesome,
                            value = if (plus) ({ Text(stringResource(R.string.subscription_plus)) }) else null,
                        ),
                        SettingsPage(stringResource(R.string.account_menu_help), AppRoute.Help, current, R.drawable.ic_support),
                        SettingsPage(stringResource(R.string.settings_licenses), AppRoute.Licenses, current, R.drawable.ic_description),
                    ).filterNot { !session.isResolved && it.route == AppRoute.Subscription },
                    open,
                )

                if (account != null) {
                    ListRow(
                        headline = { Text(stringResource(R.string.account_menu_log_out)) },
                        leading = { MarkIcon(R.drawable.ic_logout, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                        onClick = {
                            app.scope.launch {
                                when (app.sessions.signOut()) {
                                    SignOutResult.SignedOut -> navigator.closeSection()
                                    is SignOutResult.Failed -> app.snackbars.show(R.string.account_sign_out_failed)
                                }
                            }
                        },
                        chevron = false,
                    )
                }
            }
        }
    }
}

/** The time reminders go out, or that none are on: what TalkBack hears for the switch drawn beside the row. */
@Composable
private fun remindersSummary(reminder: StudyReminder): String =
    if (reminder.email.on || reminder.push.on) reminderTime(reminder.time) else stringResource(R.string.settings_reminders_off)

/** Main's `RemindersValue`: on, its time beside the switch drawn on; off, the switch drawn off. The row opens Reminders. */
@Composable
internal fun RemindersValue(
    on: Boolean,
    time: String,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (on) Text(reminderTime(time), style = MaterialTheme.zoonkType.data)
        Switch(checked = on, onCheckedChange = null, modifier = Modifier.scale(SWITCH_SCALE).clearAndSetSemantics {})
    }
}

/** Main's `AboutYouValue`: how many About you questions have an answer, as a ring and "4 of 10". */
@Composable
internal fun AboutYouValue(
    answered: Int,
    total: Int,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        GoalRing(answered.toFloat() / total, size = 16.dp)
        Text(
            stringResource(R.string.settings_about_you_value, formatCount(answered), formatCount(total)),
            style = MaterialTheme.zoonkType.data,
        )
    }
}

@Composable
private fun formatCount(count: Int): String = NumberFormat.getIntegerInstance(currentLocale()).format(count)

/** A page in the hub with its [mark], and its [value] drawn at its end; [selected] while it's the one shown beside the hub. */
internal class SettingsPage(
    val title: String,
    val route: AppRoute,
    current: AppRoute,
    @param:DrawableRes val mark: Int,
    val selected: Boolean = current == route,
    val value: (@Composable () -> Unit)? = null,
    val spoken: String? = null,
)

/** Main's `SettingsGroup`: its pages with hairlines between them, gone beside the page shown. */
@Composable
internal fun PageGroup(
    pages: List<SettingsPage>,
    onOpen: (AppRoute) -> Unit,
) {
    Column {
        pages.forEachIndexed { index, page ->
            if (index > 0) ListDivider(besideHighlight = page.selected || pages[index - 1].selected)
            PageRow(page) { onOpen(page.route) }
        }
    }
}

/**
 * A settings page in the hub (main's `SettingsGroup` row): its mark, its name, and at its end what
 * it holds drawn (the buddy, the switch, a ring, a count). The page shown beside the hub is the highlighted row.
 */
@Composable
private fun PageRow(
    page: SettingsPage,
    onClick: () -> Unit,
) {
    ListRow(
        headline = { WholeWordsText(page.title, LocalTextStyle.current) },
        modifier = Modifier.semantics { this.selected = page.selected },
        onClick = onClick,
        highlighted = page.selected,
        stateDescription = page.spoken,
        leading = { MarkIcon(page.mark, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        meta = page.value,
    )
}

private const val SWITCH_SCALE = 0.7f

private val SETTINGS_PAGES =
    setOf(
        AppRoute.Profile,
        AppRoute.Preferences,
        AppRoute.Reminders,
        AppRoute.AboutYou,
        AppRoute.Memory,
        AppRoute.PrivacySettings,
        AppRoute.Subscription,
        AppRoute.Help,
        AppRoute.Licenses,
    )

/** Beside the hub, a page replaces the one shown, as main's settings tabs do, rather than stacking on it. */
fun AppNavigator.openSettingsPage(route: AppRoute) {
    if (currentRoute is AppRoute.ProfileQuestionEdit) back()
    if (currentRoute in SETTINGS_PAGES) back()
    open(route)
}
