package com.zoonk.schools.navigation

import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.DayItem
import com.zoonk.schools.api.models.DayItemOpens
import kotlinx.serialization.Serializable

/** One of a student's own subjects, by its id in their class, with [name] drawn at once. */
@Serializable
data class SubjectPage(
    val classSubjectId: String,
    val name: String,
) : SchoolPage

@Serializable
data class TopicPage(
    val classSubjectId: String,
    val topicId: String,
    val title: String,
) : SchoolPage

@Serializable
data class HandedInPage(
    val classSubjectId: String,
) : SchoolPage

/** What their class did while they were away. */
@Serializable
data object CatchUpPage : SchoolPage

/** Something to hand in, or what their teacher wrote about what they did. */
@Serializable
data class OwnWorkPage(
    val assignmentId: String,
    val title: String,
) : SchoolPage

@Serializable
data class LessonPage(
    val assignmentId: String,
) : SchoolPage {
    override val isTask get() = true
}

@Serializable
data class PracticePage(
    val assignmentId: String,
) : SchoolPage {
    override val isTask get() = true
}

@Serializable
data class OwnTestPage(
    val assignmentId: String,
) : SchoolPage {
    override val isTask get() = true
}

@Serializable
data class ReadAloudPage(
    val assignmentId: String,
) : SchoolPage {
    override val isTask get() = true
}

/** A student's own marks, once their teacher shared some, by [name] as their place calls them. */
@Serializable
data class OwnMarksPage(
    val name: String,
) : SchoolPage

/** A test after its results are out. */
@Serializable
data class TestResultPage(
    val assignmentId: String,
    val title: String,
) : SchoolPage

@Serializable
data class CertificatePage(
    val code: String,
) : SchoolPage

/** Where a student asks for a person, from the menu of everything they see. It opens over what they're doing, which waits. */
@Serializable
data object TalkPage : SchoolPage {
    override val isTask get() = true
}

/** Null for a lesson the class hasn't opened yet, which has no page until a press opens it for everyone. */
val DayItem.page: SchoolPage?
    get() =
        when (val opens = opens) {
            is DayItemOpens.DayItemOpensResultsOfValue -> TestResultPage(opens.value.resultsOf, title)
            is DayItemOpens.DayItemOpensAssignmentIdValue -> pageOf(opens.value.assignmentId)
            is DayItemOpens.DayItemOpensClassSubjectIdCourseIdLessonIdValue -> null
        }

private fun DayItem.pageOf(assignmentId: String): SchoolPage =
    when {
        kind == AssignmentKind.TEST -> OwnTestPage(assignmentId)
        hasWords || kind == AssignmentKind.FILE || kind == AssignmentKind.WRITING -> OwnWorkPage(assignmentId, title)
        kind == AssignmentKind.READ_ALOUD -> ReadAloudPage(assignmentId)
        kind == AssignmentKind.PRACTICE -> PracticePage(assignmentId)
        else -> LessonPage(assignmentId)
    }
