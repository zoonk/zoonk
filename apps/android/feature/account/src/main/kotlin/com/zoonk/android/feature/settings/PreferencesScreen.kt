package com.zoonk.android.feature.settings

import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.annotation.DrawableRes
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.country.CountrySheet
import com.zoonk.android.feature.country.choices
import com.zoonk.android.feature.country.shownLanguage
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.look
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearningProfile
import kotlinx.coroutines.launch
import java.util.Locale
import com.zoonk.api.models.Buddy as ProfileBuddy

/** A change that didn't save is put back, and the page says so in the app's snackbars, on the visit that changed it. */
@OptIn(SavedStateHandleSaveableApi::class)
class PreferencesViewModel(
    private val profile: LearningProfileStore,
    handle: SavedStateHandle,
) : ViewModel() {
    val visit = Visit()

    /** A change that didn't save on this visit. */
    val saveFailed = visit.outcome<Unit>()

    /** The buddy editor, kept open through a reclaimed process. */
    var isEditingBuddy by handle.saveable { mutableStateOf(false) }
        private set

    /** The buddy editor while it shows: its save closes it or says it didn't, and closing it ends it. */
    val buddyEditor = visit.opening()

    /** The open editor's change saved, so it closes. */
    val buddySaved = buddyEditor.outcome<Unit>()

    private val buddyFailure = buddyEditor.outcome<Unit>()

    var isSavingBuddy by mutableStateOf(false)
        private set

    /** The open editor's change didn't save. */
    val buddySaveFailed get() = buddyFailure.value != null

    fun editBuddy(editing: Boolean) {
        isEditingBuddy = editing
    }

    fun setSoundsEnabled(enabled: Boolean) = save { profile.setSoundsEnabled(enabled) }

    fun setHomeCountry(country: CountryChoice) = save { profile.setHomeCountry(country) }

    fun setBuddy(
        kind: BuddyKind,
        glasses: BuddyGlasses,
        name: String,
    ) {
        if (isSavingBuddy) return
        isSavingBuddy = true
        buddyFailure.clear()
        val started = buddyEditor.number
        viewModelScope.launch {
            val saved =
                profile.setBuddy(
                    ProfileBuddy.Kind.entries.first { it.value == kind.key },
                    ProfileBuddy.Glasses.entries.first { it.value == glasses.key },
                    name.trim().ifEmpty { null },
                )
            isSavingBuddy = false
            (if (saved) buddySaved else buddyFailure).send(started, Unit)
        }
    }

    private fun save(write: suspend () -> Boolean) {
        val started = visit.number
        viewModelScope.launch { if (!write()) saveFailed.send(started, Unit) }
    }
}

/**
 * Main's preferences: the buddy's card, then one group of marked rows: lesson sounds, the app's language,
 * which Android's own per-app language setting changes, and where the learner lives. Visitors only get the language.
 */
@Composable
fun PreferencesScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val profile by app.learningProfile.profile.collectShown()
    val summary by app.learnerSummary.summary.collectShown()
    val preferences = viewModel { PreferencesViewModel(app.learningProfile, createSavedStateHandle()) }
    VisitOf(preferences.visit)
    ActOn(preferences.saveFailed) { app.snackbars.show(R.string.settings_preferences_save_failed) }
    val scope = rememberCoroutineScope()

    PageScaffold(onBack = {
        navigator.back()
    }, title = { Text(stringResource(R.string.settings_preferences)) }, columnWidth = SETTINGS_COLUMN_WIDTH) { padding ->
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
                PageTitleRow(stringResource(R.string.settings_preferences), Modifier.padding(horizontal = LIST_ITEM_INSET))

                when (val state = profile) {
                    is LoadState.Loaded -> {
                        val look = summary.value?.buddy?.look() ?: BuddyLook()
                        BuddySection(state.value, look, preferences)
                    }

                    is LoadState.Failed -> {
                        LoadFailedMessage(onRetry = { scope.launch { app.learningProfile.profile.refresh() } })
                    }

                    LoadState.Loading -> {
                        CircularProgressIndicator(Modifier.align(Alignment.CenterHorizontally))
                    }

                    LoadState.Idle, LoadState.Empty -> {}
                }

                PreferenceRows((profile as? LoadState.Loaded)?.value, preferences)
            }
        }
    }
}

@Composable
internal fun BuddySection(
    profile: LearningProfile,
    summaryLook: BuddyLook,
    preferences: PreferencesViewModel,
) {
    val kind = BuddyKind.of(profile.buddy.kind.value)
    val glasses = BuddyGlasses.of(profile.buddy.glasses.value)
    val look = summaryLook.copy(kind = kind, glasses = glasses)
    val editLabel = if (profile.buddy.picked) R.string.settings_preferences_change else R.string.settings_preferences_choose_buddy

    BuddyCard(look, buddyName(kind, profile.buddy.name), Modifier.padding(horizontal = LIST_ITEM_INSET)) {
        OutlinedButton(onClick = { preferences.editBuddy(true) }, size = ButtonSize.Small) { Text(stringResource(editLabel)) }
    }

    if (preferences.isEditingBuddy) {
        VisitOf(preferences.buddyEditor)
        ActOn(preferences.buddySaved) { preferences.editBuddy(false) }
        BuddyEditor(
            look = look,
            name = profile.buddy.name.orEmpty(),
            knownKind = kind.key == profile.buddy.kind.value,
            knownGlasses = glasses.key == profile.buddy.glasses.value,
            earnedGlasses = profile.availableGlasses.map { BuddyGlasses.of(it.value) }.toSet() + BuddyGlasses.Round,
            isSaving = preferences.isSavingBuddy,
            saveFailed = preferences.buddySaveFailed,
            onClose = { preferences.editBuddy(false) },
            onSave = preferences::setBuddy,
        )
    }
}

/** Main's `CurrentBuddyCard`: the buddy drawn whole, its name under "Your buddy", and [action] at the card's end. */
@Composable
private fun BuddyCard(
    look: BuddyLook,
    name: String,
    modifier: Modifier = Modifier,
    action: @Composable () -> Unit,
) {
    val stacked = LocalDensity.current.fontScale >= LARGE_TEXT
    Column(
        modifier
            .fillMaxWidth()
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, MaterialTheme.shapes.large)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(64.dp), contentAlignment = Alignment.Center) { StandingBuddy(look, 64.dp) }
            Column(Modifier.weight(1f)) {
                Text(
                    stringResource(R.string.settings_preferences_buddy),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                Text(name, style = MaterialTheme.zoonkType.sheetTitle, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (!stacked) action()
        }
        if (stacked) action()
    }
}

/** From this font scale a row's value goes under its title, and the buddy card's button under the buddy, so no word breaks. */
private const val LARGE_TEXT = 1.5f

/** What a row is set to: at its end, or under its title once the text is large. */
@Composable
private fun valueSlots(value: String): Pair<(@Composable () -> Unit)?, (@Composable () -> Unit)?> =
    if (LocalDensity.current.fontScale >= LARGE_TEXT) {
        val under: @Composable () -> Unit = { Text(value) }
        under to null
    } else {
        val end: @Composable () -> Unit = { SettingValue(value) }
        null to end
    }

@Composable
internal fun SwitchRow(
    title: String,
    description: String?,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    @DrawableRes mark: Int? = null,
) {
    ListRow(
        headline = { Text(title) },
        leading = mark?.let { { MarkIcon(it, tint = MaterialTheme.colorScheme.onSurfaceVariant) } },
        supporting = listRowDescription(description),
        trailing = { Switch(checked = checked, onCheckedChange = null) },
        modifier = Modifier.toggleable(value = checked, role = Role.Switch, onValueChange = onCheckedChange),
    )
}

/** What a row is set to, at its end in quiet words (main's select). */
@Composable
private fun SettingValue(text: String) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

/**
 * Lesson sounds for a learner with a profile, the app's language, which Android keeps per app from API 33
 * (below it the app follows the system's), and where the learner lives: one group, each row marked.
 */
@Composable
internal fun PreferenceRows(
    profile: LearningProfile?,
    preferences: PreferencesViewModel,
) {
    val perAppLanguage = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
    if (!perAppLanguage && profile == null) return
    val context = LocalContext.current

    Column {
        profile?.let {
            SwitchRow(
                title = stringResource(R.string.settings_preferences_sounds),
                description = null,
                checked = it.soundsEnabled,
                onCheckedChange = preferences::setSoundsEnabled,
                mark = R.drawable.ic_volume_up,
            )
        }
        if (perAppLanguage) {
            val (under, end) = valueSlots(appLanguageName(currentLocale()))
            ListRow(
                headline = { Text(stringResource(R.string.settings_preferences_app_language)) },
                leading = { MarkIcon(R.drawable.ic_translate, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
                supporting = under,
                trailing = end,
                onClick = {
                    context.startActivity(
                        Intent(Settings.ACTION_APP_LOCALE_SETTINGS, "package:${context.packageName}".toUri()),
                    )
                },
                chevron = true,
            )
        }
        profile?.let { HomeCountryRow(it, preferences) }
    }
}

/** Where the learner lives, from where they signed in until they change it: a pick saves at once. "Not set" shows only when nobody knows. */
@Composable
private fun HomeCountryRow(
    profile: LearningProfile,
    preferences: PreferencesViewModel,
) {
    var choosing by rememberSaveable { mutableStateOf(false) }
    val title = stringResource(R.string.settings_home_country)

    val (under, end) = valueSlots(profile.homeCountryName ?: stringResource(R.string.settings_home_country_none))
    ListRow(
        headline = { Text(title) },
        leading = { MarkIcon(R.drawable.ic_location_on, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        supporting = under,
        trailing = end,
        onClick = { choosing = true },
        chevron = true,
    )
    if (choosing) {
        CountrySheet(
            title = title,
            suggested = profile.suggested.choices(),
            language = shownLanguage(),
            selected = profile.homeCountry,
            onPick = { picked ->
                choosing = false
                picked?.let(preferences::setHomeCountry)
            },
            onDismiss = { choosing = false },
        )
    }
}

/** As each language names itself, with the country Zoonk writes it for where it has more than one. */
@Composable
private fun appLanguageName(locale: Locale): String =
    when (locale.language) {
        "en" -> stringResource(R.string.settings_app_language_en)
        "es" -> stringResource(R.string.settings_app_language_es)
        "pt" -> stringResource(R.string.settings_app_language_pt)
        else -> locale.getDisplayLanguage(locale).replaceFirstChar { it.titlecase(locale) }
    }
