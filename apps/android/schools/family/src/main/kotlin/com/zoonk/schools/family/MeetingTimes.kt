package com.zoonk.schools.family

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MeetingWay
import com.zoonk.schools.api.models.SeeMeetingTimesOutput
import com.zoonk.schools.api.models.SeeMeetingTimesOutputTaken
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.SchoolGrid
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
    onNext: (() -> Unit)?,
) {
    val resource = messages.times(deliveryId)
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    var isPicking by rememberSaveable { mutableStateOf(false) }

    when (val shown = state) {
        is LoadState.Loaded -> {
            val taken = shown.value.taken
            val hasOthers = shown.value.times.isNotEmpty()
            when {
                taken != null && (!isPicking || !hasOthers) -> {
                    Booked(taken, shown.value.timeZone, model, hasOthers, onChange = { isPicking = true })
                    NextQuestion(onNext)
                }

                !hasOthers -> {
                    Text(stringResource(R.string.school_family_meet_none), style = MaterialTheme.typography.bodyLarge)
                }

                else -> {
                    OfferedTimes(shown.value, model.busy != null) { slotId ->
                        isPicking = false
                        model.book(slotId)
                    }
                    if (taken != null) {
                        TextButton(onClick = { isPicking = false }, edge = ButtonEdge.Start) {
                            Text(stringResource(R.string.school_family_meet_keep))
                        }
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
private fun MeetingWay.icon(): Int =
    when (this) {
        MeetingWay.PHONE -> ZoonkR.drawable.ic_call
        MeetingWay.VIDEO -> R.drawable.ic_videocam
        else -> ZoonkR.drawable.ic_location_on
    }

@StringRes
private fun MeetingWay.words(): Int =
    when (this) {
        MeetingWay.PHONE -> R.string.school_meetings_phone
        MeetingWay.VIDEO -> R.string.school_meetings_video
        else -> R.string.school_meetings_in_person
    }

@Composable
internal fun MeetingPlace(
    how: MeetingWay,
    place: String?,
) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    val words = stringResource(how.words())
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(how.icon()), contentDescription = null, Modifier.size(18.dp), tint = quiet)
        if (how == MeetingWay.VIDEO && place != null) {
            val context = LocalContext.current
            TextButton(onClick = { openWebPage(context, place) }) { Text(words) }
        } else {
            Text(listOfNotNull(words, place?.takeIf { it.isNotBlank() }).joinToString(", "), color = quiet)
        }
    }
}

/** The one they have, with where it is, and what gives it back. */
@Composable
private fun Booked(
    taken: SeeMeetingTimesOutputTaken,
    timeZone: String,
    model: AnswerViewModel,
    hasOthers: Boolean,
    onChange: () -> Unit,
) {
    val at = taken.startsAt.toJavaInstant()
    Column(Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }, Arrangement.spacedBy(20.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            DoneMark(Modifier.padding(top = 6.dp).size(28.dp))
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(showSchoolTime(at, timeZone), style = MaterialTheme.typography.headlineMedium)
                Text(showSchoolDay(at, timeZone, DateStyle.WeekdayDay), style = MaterialTheme.typography.bodyLarge)
                MeetingPlace(taken.how, taken.place)
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (hasOthers) {
                OutlinedButton(onClick = onChange, enabled = model.busy == null, colors = answerColors()) {
                    Text(stringResource(R.string.school_family_meet_another))
                }
            }
            TextButton(onClick = { model.book(null) }, busy = model.busy == AnswerViewModel.GIVE_BACK) {
                Text(stringResource(R.string.school_family_meet_cancel))
            }
        }
    }
}

@Composable
private fun TimeButton(
    time: String,
    isPicked: Boolean,
    onPick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    OutlinedButton(
        onPick,
        Modifier.heightIn(min = 56.dp).semantics { selected = isPicked },
        colors =
            if (isPicked) {
                ButtonDefaults.outlinedButtonColors(containerColor = colors.onSurface, contentColor = colors.surface)
            } else {
                answerColors()
            },
    ) { Text(time, maxLines = 1, softWrap = false, style = MaterialTheme.typography.titleMedium) }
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
        offered.times.groupBy { it.how to it.place }.forEach { (where, slots) ->
            MeetingPlace(where.first, where.second)
            slots
                .groupBy {
                    it.startsAt
                        .toJavaInstant()
                        .atZone(zone)
                        .toLocalDate()
                }.forEach { (_, times) ->
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            showSchoolDay(times.first().startsAt.toJavaInstant(), offered.timeZone, DateStyle.WeekdayDayShort),
                            Modifier.semantics { heading() },
                            style = MaterialTheme.typography.titleSmall,
                        )
                        SchoolGrid(least = 96.dp, gap = 10.dp) {
                            times.forEach { time ->
                                TimeButton(showSchoolTime(time.startsAt.toJavaInstant(), offered.timeZone), time.id == current) {
                                    picked = time.id
                                }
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
