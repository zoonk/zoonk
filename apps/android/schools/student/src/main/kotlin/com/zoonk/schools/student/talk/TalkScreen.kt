package com.zoonk.schools.student.talk

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeTalkOutput
import com.zoonk.schools.api.models.SeeTalkOutputAsked
import com.zoonk.schools.api.models.SeeTalkOutputHelper
import com.zoonk.schools.api.models.SeeTalkOutputLinesInner
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.study.ReadPage
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.Face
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

    fun ask() {
        if (isAsking) return
        val asked = visit.number
        isAsking = true
        failure.clear()
        viewModelScope.launch {
            if (students.askForPerson() is MutationResult.Failed) failure.send(asked, Unit) else students.talk.refresh()
            isAsking = false
        }
    }
}

/** One person, one press, no reason asked. The country's own free line is always under it. */
@Composable
internal fun TalkScreen(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model = viewModel { TalkViewModel(app.students) }
    VisitOf(model.visit)
    val talk = app.students.talk
    val state by talk.collectShown()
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

    ReadPage(
        stringResource(R.string.school_talk_title),
        talk,
        onBack = { navigator.back() },
        bottomBar = { shown -> shown.helper?.takeIf { shown.asked == null }?.let { helper -> { AskBar(helper, model) } } },
    ) { shown ->
        shown.helper?.let { Helper(it, shown.asked) }
        Lines(shown)
    }
}

private val LOOK_AGAIN = 20.seconds

@Composable
private fun AskBar(
    helper: SeeTalkOutputHelper,
    model: TalkViewModel,
) {
    if (model.hasFailed) InlineFailure(stringResource(ZoonkR.string.suggestion_save_failed))
    TaskActions { main ->
        Button(
            onClick = model::ask,
            modifier = main,
            busy = model.isAsking,
        ) { Text(stringResource(R.string.school_talk_ask, helper.shortName)) }
    }
}

@Composable
private fun Helper(
    helper: SeeTalkOutputHelper,
    asked: SeeTalkOutputAsked?,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.surfaceContainerLow, RoundedCornerShape(24.dp))
            .padding(horizontal = 24.dp, vertical = 40.dp),
        Arrangement.spacedBy(20.dp),
        Alignment.CenterHorizontally,
    ) {
        Face(helper.initials, size = 96.dp)
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(helper.name, textAlign = TextAlign.Center, style = MaterialTheme.typography.headlineSmall)
            helper.place?.let {
                Text(
                    it,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.bodyLarge,
                )
            }
        }
        Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { if (asked != null) Asked(asked) }
    }
}

@Composable
private fun Asked(asked: SeeTalkOutputAsked) {
    val coming = asked.coming
    val names = formatList(asked.known, currentLocale())
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
        DoneMark()
        Text(
            if (coming != null) {
                stringResource(R.string.school_talk_coming, coming)
            } else {
                pluralStringResource(R.plurals.school_talk_known, asked.known.size, names)
            },
            style = MaterialTheme.typography.titleMedium,
        )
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
            leading = { MarkIcon(ZoonkR.drawable.ic_call) },
            supporting = {
                Text(
                    stringResource(if (line.allDay) R.string.school_talk_line_any_time else R.string.school_talk_line, line.name),
                )
            },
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
