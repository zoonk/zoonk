package com.zoonk.schools.classes

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.labelCased
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.DoneWork
import com.zoonk.schools.api.models.SeeStudentLearningOutput
import com.zoonk.schools.api.models.SeeStudentWorkOutput
import com.zoonk.schools.api.models.SkillCode
import com.zoonk.schools.api.models.StudentSkill
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.classes.paths.GivenPath
import com.zoonk.schools.classes.paths.GivenPathSheet
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.DayDetail
import com.zoonk.schools.ui.FirstRows
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.OutsideMark
import com.zoonk.schools.ui.SubjectPicture
import com.zoonk.schools.ui.pictureKind
import com.zoonk.schools.ui.readName
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showPastDay
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import com.zoonk.android.R as ZoonkR

private const val MOST_SKILLS = 4

/** The paths a student is on, each with what said they need it. */
@Composable
internal fun StudentPaths(
    personId: String,
    work: SeeStudentWorkOutput,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val classId = work.classId ?: return
    val today = work.today?.toJavaLocalDate() ?: return
    // The path and its subject.
    var changing by rememberSaveable(personId) { mutableStateOf<Pair<String, String>?>(null) }
    for (path in work.paths) {
        key(path.id) {
            GivenPath(path, today, onChange = { changing = path.id to path.classSubjectId }) {
                navigator.open(SkillPage(personId, path.goal.id, path.goal.name))
            }
        }
    }
    changing?.let { (pathId, subjectId) ->
        // They may be on another one by now, which is the one to change.
        val path = work.paths.find { it.id == pathId } ?: work.paths.find { it.classSubjectId == subjectId && !it.isFinished }
        if (path != null) GivenPathSheet(path, classId, personId, app, onClose = { changing = null })
    }
}

/** Every skill a student was asked about, by subject: what needs a hand first, then what they're getting to, then what they know. */
@Composable
internal fun StudentSkills(
    learning: SeeStudentLearningOutput,
    onOpen: (StudentSkill) -> Unit,
) {
    val language = currentLocale().language
    val subjects = learning.subjects.filter { it.skills.isNotEmpty() }
    for (subject in subjects) {
        key(subject.key) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // With one alone, the skills themselves say which.
                if (subjects.size > 1) {
                    Row(Modifier, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                        SubjectPicture(subject.key, 36.dp, learning.languages)
                        SectionHeader(subject.name.readName(language, learning.languages))
                    }
                }
                FirstRows(subject.skills, MOST_SKILLS, mark = 20.dp) { skill ->
                    ListRow(
                        headline = { ItemLine(skill.name, style = MaterialTheme.typography.bodyLarge) },
                        onClick = if (subject.mayOpen) ({ onOpen(skill) }) else null,
                        leading = { LevelMark(skill.level) },
                        meta = if (skill.codes.isEmpty()) null else ({ SkillCodes(skill.codes) }),
                    )
                }
            }
        }
    }
}

/** What the official curriculum, or an exam, calls a skill. */
@Composable
internal fun SkillCodes(codes: List<SkillCode>) {
    for (one in codes) DayDetail(one.code)
}

/** Where a student is with a skill: an empty amber ring, a half full one, or a check. */
@Composable
internal fun LevelMark(level: StudentSkill.Level) {
    val words =
        when (level) {
            StudentSkill.Level.NEEDS_HAND -> R.string.school_level_needs_hand
            StudentSkill.Level.GETTING_THERE -> R.string.school_level_getting_there
            StudentSkill.Level.KNOWS -> R.string.school_level_knows
            StudentSkill.Level.UNKNOWN_DEFAULT_OPEN_API -> return
        }
    val said = stringResource(words)
    val colors = MaterialTheme.colorScheme
    val warning = MaterialTheme.zoonk.warning
    val size = 20.dp * glyphScale()
    Box(
        Modifier.size(size).clearAndSetSemantics {
            contentDescription = said
            role = Role.Image
        },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.matchParentSize()) {
            when (level) {
                StudentSkill.Level.NEEDS_HAND -> {
                    val line = 3.dp.toPx()
                    drawCircle(warning, radius = (this.size.minDimension - line) / 2, style = Stroke(line))
                }

                StudentSkill.Level.GETTING_THERE -> {
                    drawCircle(colors.surfaceContainerHighest)
                    clipRect(top = this.size.height / 2) { drawCircle(colors.tertiary) }
                }

                else -> {
                    drawCircle(colors.tertiary)
                }
            }
        }
        if (level == StudentSkill.Level.KNOWS) {
            Icon(painterResource(ZoonkR.drawable.ic_check), null, Modifier.size(size * 0.7f), colors.surface)
        }
    }
}

/** What a student did, the newest first. Nothing here says what they didn't. */
@Composable
internal fun StudentDone(
    done: List<DoneWork>,
    today: LocalDate,
) {
    val web = rememberOpenSchoolPage()
    val locale = currentLocale()
    PageSection(stringResource(R.string.school_student_did)) {
        FirstRows(done) { one ->
            ListRow(
                headline = { Text(one.title) },
                onClick = { web(if (one.kind == AssignmentKind.TEST) "tests/${one.assignmentId}" else "given/${one.assignmentId}") },
                leading = { KindPicture(one.kind.pictureKind(), 44.dp, picture = one.picture) },
                supporting = { Text(showPastDay(one.doneOn.toJavaLocalDate(), today, locale).labelCased(locale)) },
                meta = { HowItWent(one) },
                trailing = { OutsideMark() },
            )
        }
    }
}

/** How many they got right, or that they did it. */
@Composable
private fun HowItWent(done: DoneWork) {
    val marks = done.marks
    if (marks == null) {
        val said = stringResource(R.string.school_attendance_done)
        DoneMark(Modifier.semantics { contentDescription = said })
    } else {
        val said = stringResource(R.string.school_path_right, marks.right, marks.of)
        Text("${marks.right}/${marks.of}", Modifier.clearAndSetSemantics { contentDescription = said }, MaterialTheme.colorScheme.onSurface)
    }
}
