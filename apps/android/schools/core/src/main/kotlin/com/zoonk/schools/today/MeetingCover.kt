package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.factsLine
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ClassState
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.data.HowItWent
import com.zoonk.schools.ui.CoverButton
import com.zoonk.schools.ui.HereChip
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.Taken
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showClockTime

@Composable
fun MeetingCover(
    meeting: ListTodayOutputMeetingsInner,
    name: String,
    crest: ShownSchool?,
    hasLessons: Boolean,
    offline: Boolean,
    step: DayStep,
    model: HowItWentViewModel,
    onAttendance: () -> Unit,
    onOpen: () -> Unit,
    onNote: () -> Unit,
    classTime: String? = null,
) {
    val plan = meeting.plans.firstOrNull()
    val taken = meeting.roll?.taken
    val finish = !offline && step == DayStep.HowItWent
    val openWeb = rememberOpenSchoolPage()
    val title =
        when {
            !finish -> plan?.title ?: name
            plan != null -> stringResource(R.string.school_today_finish)
            else -> stringResource(R.string.school_today_did_have, meeting.className)
        }
    val line =
        if (finish) {
            listOfNotNull(name, plan?.title).joinToString()
        } else if (classTime != null) {
            factsLine(classTime, meeting.note?.let { "“$it”" })
        } else {
            factsLine(name.takeIf { it != title }, meeting.starts?.let { showClockTime(it) }, meeting.note?.let { "“$it”" })
        }
    SchoolCover(
        title,
        PictureKind.Plan,
        line = line,
        art = { SubjectPicture(meeting.subjectKey, it, meeting.languages, plan?.picture) },
        tag = crest?.let { { SchoolCrest(it, isNamed = true) } },
        chip = taken?.takeIf { classTime == null }?.let { { HereChip(Taken(it.here, it.of), onAttendance) } },
    ) {
        when {
            step == DayStep.Attendance -> {
                CoverButton(stringResource(R.string.school_today_take_attendance), onClick = onAttendance)
            }

            offline -> {
                if (taken == null &&
                    meeting.roll != null
                ) {
                    CoverButton(stringResource(R.string.school_today_attendance), onClick = onAttendance)
                }
            }

            finish -> {
                FinishChoices(meeting, model, onNote)
            }

            plan != null && hasLessons -> {
                val start = step == DayStep.Start && meeting.state == ClassState.PLANNED
                CoverButton(
                    stringResource(if (start) R.string.school_today_start_class else R.string.school_today_open_plan),
                    inBrowser = true,
                ) {
                    openWeb(if (start) "plans/${plan.id}/teach" else "plans/${plan.id}")
                }
            }

            hasLessons && meeting.classSubjectId != null -> {
                CoverButton(stringResource(R.string.school_today_plan_it), inBrowser = true) {
                    openWeb("classes/${meeting.classId}/plan?subject=${meeting.classSubjectId}")
                }
            }

            classTime == null -> {
                CoverButton(stringResource(R.string.school_today_open_class), onClick = onOpen)
            }
        }
    }
}

@Composable
private fun FinishChoices(
    meeting: ListTodayOutputMeetingsInner,
    model: HowItWentViewModel,
    onNote: () -> Unit,
) {
    val planned = meeting.plans.isNotEmpty()
    FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
        OutlinedButton({ model.save(meeting, HowItWent.Taught, "", false) }, enabled = !model.isSaving, size = ButtonSize.Large) {
            Text(stringResource(R.string.school_today_yes))
        }
        OutlinedButton(
            { model.save(meeting, if (planned) HowItWent.Started else HowItWent.Skipped, "", false) },
            enabled = !model.isSaving,
            size = ButtonSize.Large,
        ) { Text(stringResource(if (planned) R.string.school_today_partial else R.string.school_today_no)) }
        if (planned) {
            TextButton({ model.save(meeting, HowItWent.Skipped, "", false) }, enabled = !model.isSaving) {
                Text(stringResource(R.string.school_today_did_not_meet))
            }
        }
        TextButton(onNote, enabled = !model.isSaving) { Text(stringResource(R.string.school_today_board)) }
    }
    if (model.hasFailed) Text(stringResource(R.string.school_not_saved), color = MaterialTheme.colorScheme.error)
}
