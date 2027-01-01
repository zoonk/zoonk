package com.zoonk.schools.student.talk

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeTalkOutput
import com.zoonk.schools.api.models.SeeTalkOutputAsked
import com.zoonk.schools.api.models.SeeTalkOutputHelpersInner
import com.zoonk.schools.api.models.SeeTalkOutputLinesInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.audio.rememberDeviceVoice
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.buddy.look
import com.zoonk.schools.student.buddy.named
import com.zoonk.schools.student.buddy.ownBuddy
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.well
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds
import com.zoonk.android.R as ZoonkR

internal class TalkViewModel(
    private val students: StudentStore,
) : ViewModel() {
    val visit = Visit()
    private val failure = visit.outcome<Unit>()

    var isAsking by mutableStateOf(false)
        private set
    val hasFailed get() = failure.value != null

    fun ask(helperId: String) {
        if (isAsking) return
        val asked = visit.number
        isAsking = true
        failure.clear()
        viewModelScope.launch {
            if (students.askForPerson(helperId) is MutationResult.Failed) failure.send(asked, Unit) else students.talk.refresh()
            isAsking = false
        }
    }
}

@Composable
internal fun TalkScreen(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model = viewModel { TalkViewModel(app.students) }
    VisitOf(model.visit)
    val talk = app.students.talk
    val state by talk.collectShown()
    val fresh by talk.freshState.collectAsStateWithLifecycle()
    val isWaiting = state.value?.asked != null
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    // While someone is on their way, the page says who, without the student doing anything.
    LaunchedEffect(isWaiting) {
        if (!isWaiting) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(LOOK_AGAIN)
                talk.refresh()
            }
        }
    }

    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    var atSchool by rememberSaveable { mutableStateOf(false) }
    val shown = state.value
    val asked = shown?.asked?.takeIf { it.comingId != null || it.knownIds.isNotEmpty() }
    val helpers =
        shown
            ?.helpers
            .orEmpty()
            .takeUnless { fresh is LoadState.Failed }
            .orEmpty()
    val line = shown?.lines?.firstOrNull()?.takeIf { helpers.isEmpty() || (!shown.isAnybodyThere && !atSchool) }
    val helper = helpers.singleOrNull() ?: helpers.find { it.personId == picked }
    val back: () -> Unit = {
        when {
            asked != null -> navigator.back()
            picked != null -> picked = null
            atSchool -> atSchool = false
            else -> navigator.back()
        }
    }
    BackHandler(enabled = asked == null && (picked != null || atSchool), onBack = back)
    ResourcePage(
        title = null,
        talk,
        state,
        onBack = back,
        bottomBar =
            when {
                asked != null -> {
                    null
                }

                line != null -> {
                    { CallBar(line) }
                }

                helper != null -> {
                    { AskBar(helper, model) }
                }

                else -> {
                    null
                }
            },
    ) { page ->
        PageColumn(gap = 20.dp) {
            when {
                asked != null -> {
                    Waiting(page, asked)
                }

                line != null -> {
                    FreeLine(line)
                    if (helpers.isNotEmpty()) {
                        OutlinedButton({ atSchool = true }, Modifier.fillMaxWidth()) {
                            Text(stringResource(R.string.school_talk_school))
                        }
                    }
                }

                helper != null -> {
                    Helper(helper, heard = stringResource(R.string.school_talk_ask, helper.shortName))
                }

                helpers.isEmpty() -> {
                    NearYou()
                }

                else -> {
                    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
                        KindPicture(PictureKind.AskAdult, 80.dp)
                        Text(
                            stringResource(R.string.school_talk_who),
                            Modifier.semantics { heading() },
                            textAlign = TextAlign.Center,
                            style = MaterialTheme.typography.headlineMedium,
                        )
                    }
                    helpers.forEach { adult ->
                        Helper(adult) { picked = adult.personId }
                    }
                }
            }
        }
    }
}

private val LOOK_AGAIN = 20.seconds

@Composable
private fun AskBar(
    helper: SeeTalkOutputHelpersInner,
    model: TalkViewModel,
) {
    val young =
        (
            LocalPeopleHere.current.current
                ?.who
                ?.age ?: 18
        ) < 18
    if (model.hasFailed) InlineFailure(stringResource(ZoonkR.string.suggestion_save_failed))
    TaskActions { main ->
        Button(
            onClick = { model.ask(helper.personId) },
            modifier = if (young) main.heightIn(min = 88.dp) else main,
            busy = model.isAsking,
        ) {
            if (young) KindPicture(PictureKind.AskAdult, 44.dp)
            Text(stringResource(R.string.school_talk_ask, helper.shortName), Modifier.padding(horizontal = 8.dp))
        }
    }
}

@Composable
private fun Hear(
    words: String,
    modifier: Modifier = Modifier,
) {
    val voice = rememberDeviceVoice()
    val locale = currentLocale()
    OutlinedIconButton({ voice.say(words, locale) }, modifier.size(56.dp), shape = CircleShape) {
        Icon(painterResource(ZoonkR.drawable.ic_volume_up), stringResource(R.string.school_read_hear, words))
    }
}

@Composable
private fun Helper(
    helper: SeeTalkOutputHelpersInner,
    heard: String = helper.shortName,
    pick: (() -> Unit)? = null,
) {
    Box {
        val surface = if (pick == null) Modifier else Modifier.well(24.dp).clickable(role = Role.Button, onClick = pick)
        Column(
            surface.fillMaxWidth().padding(horizontal = 16.dp, vertical = if (pick == null) 32.dp else 20.dp),
            Arrangement.spacedBy(12.dp),
            Alignment.CenterHorizontally,
        ) {
            PersonFace(helper.personId, helper.initials, size = if (pick == null) 128.dp else 96.dp)
            Text(helper.shortName, textAlign = TextAlign.Center, style = MaterialTheme.typography.headlineSmall)
            helper.place?.let {
                Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
            }
        }
        Hear(listOfNotNull(heard, helper.place).joinToString(". "), Modifier.align(Alignment.TopEnd).padding(8.dp))
    }
}

@Composable
private fun Waiting(
    page: SeeTalkOutput,
    asked: SeeTalkOutputAsked,
) {
    val known = page.helpers.filter { it.personId in asked.knownIds }
    val coming = page.helpers.find { it.personId == asked.comingId }
    val one = coming ?: known.singleOrNull()
    if (one == null) {
        known.forEach { Helper(it) }
        NearYou()
        Lines(page)
        return
    }
    val words =
        if (coming != null) {
            stringResource(R.string.school_talk_coming, one.shortName)
        } else {
            stringResource(R.string.school_talk_known, one.shortName)
        }
    Column(
        Modifier.fillMaxWidth().padding(vertical = 36.dp),
        Arrangement.spacedBy(24.dp),
        Alignment.CenterHorizontally,
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            PersonFace(one.personId, one.initials, size = 100.dp)
            LinearProgressIndicator(progress = { if (coming == null) 0.25f else 0.75f }, modifier = Modifier.weight(1f))
            val buddy = ownBuddy()
            if (buddy != null) {
                StandingBuddy(buddy.look, 88.dp, Modifier.named(buddy))
            } else {
                val here = LocalPeopleHere.current
                val name = here.current?.who?.name
                val id = here.school?.personId
                if (name != null && id != null) PersonFace(id, initialsOf(name), size = 80.dp)
            }
        }
        Text(
            words,
            Modifier.semantics {
                liveRegion = LiveRegionMode.Polite
            },
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.headlineMedium,
        )
        Hear(words)
    }
}

@Composable
private fun NearYou() {
    val label = stringResource(R.string.school_talk_near)
    ListRow(
        headline = { Text(label) },
        leading = { KindPicture(PictureKind.AskAdult, 56.dp) },
        trailing = { Hear(label) },
    )
}

@Composable
private fun CallBar(line: SeeTalkOutputLinesInner) {
    val context = LocalContext.current
    TaskActions { main ->
        Button({ context.dial(line) }, main) { Text(stringResource(R.string.school_talk_call)) }
    }
}

@Composable
private fun SeeTalkOutputLinesInner.description() =
    stringResource(if (allDay) R.string.school_talk_line_any_time else R.string.school_talk_line, name)

@Composable
private fun FreeLine(line: SeeTalkOutputLinesInner) {
    Column(
        Modifier.fillMaxWidth().padding(vertical = 24.dp),
        Arrangement.spacedBy(16.dp),
        Alignment.CenterHorizontally,
    ) {
        KindPicture(PictureKind.Call, 144.dp)
        Text(line.phone, style = MaterialTheme.typography.displayMedium, textAlign = TextAlign.Center)
        Text(line.description(), textAlign = TextAlign.Center)
        Hear(line.phone + ". " + line.description())
    }
}

@Composable
private fun Lines(shown: SeeTalkOutput) {
    val context = LocalContext.current
    if (shown.lines.isEmpty()) return
    DayRows(shown.lines) { line ->
        ListRow(
            headline = { Text(line.phone) },
            onClick = { context.dial(line) },
            leading = { KindPicture(PictureKind.Call, 56.dp) },
            supporting = { Text(line.description()) },
            trailing = { Hear(line.phone + ". " + line.description()) },
        )
    }
}

/** The number in the phone's own dialer, which the student still presses. A tablet that can't call shows it all the same. */
private fun Context.dial(line: SeeTalkOutputLinesInner) {
    try {
        startActivity(Intent(Intent.ACTION_DIAL, "tel:${line.phone.filterNot(Char::isWhitespace)}".toUri()))
    } catch (_: ActivityNotFoundException) {
        // The number is on the screen.
    }
}
