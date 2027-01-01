package com.zoonk.schools.family

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeMeetingTimesOutput
import com.zoonk.schools.api.models.SeeMeetingTimesOutputTaken
import com.zoonk.schools.api.models.SeeMeetingTimesOutputTimesInner
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.showSchoolDay
import com.zoonk.schools.ui.showSchoolTime
import kotlinx.coroutines.launch
import java.time.ZoneId
import java.util.UUID
import kotlin.time.toJavaInstant
import com.zoonk.android.R as ZoonkR

/** The times a teacher offered, by the school's own clock. One tap picks and one books. */
@Composable
internal fun MeetingTimes(
    messages: FamilyMessages,
    deliveryId: UUID,
    model: AnswerViewModel,
) {
    val resource = messages.times(deliveryId)
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    var isPicking by rememberSaveable { mutableStateOf(false) }

    when (val shown = state) {
        is LoadState.Loaded -> {
            val taken = shown.value.taken
            when {
                taken != null && !isPicking -> {
                    Booked(taken, shown.value.timeZone, model, onChange = { isPicking = true })
                }

                shown.value.times.isEmpty() -> {
                    Text(stringResource(R.string.school_family_meet_none), style = MaterialTheme.typography.bodyLarge)
                }

                else -> {
                    OfferedTimes(shown.value, model.busy != null) { slotId ->
                        isPicking = false
                        model.book(slotId)
                    }
                }
            }
        }

        is LoadState.Failed -> {
            DidNotLoad(onRetry = { scope.launch { resource.refresh() } })
        }

        else -> {
            Skeleton(Modifier.fillMaxWidth().height(160.dp))
        }
    }
}

@DrawableRes
private fun SeeMeetingTimesOutputTaken.How.icon(): Int =
    when (this) {
        SeeMeetingTimesOutputTaken.How.PHONE -> ZoonkR.drawable.ic_call
        SeeMeetingTimesOutputTaken.How.VIDEO -> R.drawable.ic_videocam
        else -> ZoonkR.drawable.ic_location_on
    }

@StringRes
private fun SeeMeetingTimesOutputTaken.How.words(): Int =
    when (this) {
        SeeMeetingTimesOutputTaken.How.PHONE -> R.string.school_meetings_phone
        SeeMeetingTimesOutputTaken.How.VIDEO -> R.string.school_meetings_video
        else -> R.string.school_meetings_in_person
    }

/** The one they have, with where it is, and what gives it back. */
@Composable
private fun Booked(
    taken: SeeMeetingTimesOutputTaken,
    timeZone: String,
    model: AnswerViewModel,
    onChange: () -> Unit,
) {
    val at = taken.startsAt.toJavaInstant()
    val place = taken.place
    val context = LocalContext.current
    OutlinedCard(Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }) {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(20.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                DoneMark(Modifier.padding(top = 6.dp).size(28.dp))
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(showSchoolTime(at, timeZone), style = MaterialTheme.typography.headlineMedium)
                    Text(showSchoolDay(at, timeZone, DateStyle.WeekdayDay), style = MaterialTheme.typography.bodyLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        val quiet = MaterialTheme.colorScheme.onSurfaceVariant
                        Icon(painterResource(taken.how.icon()), contentDescription = null, Modifier.size(18.dp), tint = quiet)
                        if (taken.how == SeeMeetingTimesOutputTaken.How.VIDEO && place != null) {
                            TextButton(onClick = { openWebPage(context, place) }) { Text(stringResource(taken.how.words())) }
                        } else {
                            Text(place ?: stringResource(taken.how.words()), color = quiet, style = MaterialTheme.typography.bodyLarge)
                        }
                    }
                }
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = onChange, enabled = model.busy == null) {
                    Text(stringResource(R.string.school_family_meet_another))
                }
                TextButton(onClick = { model.book(null) }, busy = model.busy == AnswerViewModel.GIVE_BACK) {
                    Text(stringResource(R.string.school_family_meet_cancel))
                }
            }
        }
    }
}

/** The times still free, by day. */
@Suppress("MainActionInPage") // The answer to this message, inside it, as its other answers are.
@Composable
private fun OfferedTimes(
    offered: SeeMeetingTimesOutput,
    busy: Boolean,
    onBook: (String) -> Unit,
) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val zone = ZoneId.of(offered.timeZone)
    // One somebody else took while they looked is no longer theirs to book.
    val current = picked.takeIf { id -> offered.times.any { it.id == id } }

    Column(verticalArrangement = Arrangement.spacedBy(28.dp)) {
        offered.times.groupBy { it.how }.forEach { (how, slots) ->
            val where =
                when (how) {
                    SeeMeetingTimesOutputTimesInner.How.PHONE -> R.string.school_meetings_phone
                    SeeMeetingTimesOutputTimesInner.How.VIDEO -> R.string.school_meetings_video
                    else -> R.string.school_meetings_in_person
                }
            Text(stringResource(where), style = MaterialTheme.typography.titleMedium)
            slots
                .groupBy {
                    it.startsAt
                        .toJavaInstant()
                        .atZone(zone)
                        .toLocalDate()
                }.forEach { (_, times) ->
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            showSchoolDay(times.first().startsAt.toJavaInstant(), offered.timeZone, DateStyle.WeekdayDay),
                            Modifier.semantics { heading() },
                            style = MaterialTheme.typography.titleSmall,
                        )
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            times.forEach { time ->
                                SelectionChip(
                                    showSchoolTime(time.startsAt.toJavaInstant(), offered.timeZone),
                                    selected = time.id == current,
                                    onClick = { picked = time.id },
                                    role = Role.RadioButton,
                                )
                            }
                        }
                    }
                }
        }
        Button(
            onClick = { current?.let(onBook) },
            modifier = Modifier.fillMaxWidth(),
            enabled = current != null,
            busy = busy,
        ) { Text(stringResource(R.string.school_family_meet_book)) }
    }
}
