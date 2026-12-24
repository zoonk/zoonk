package com.zoonk.schools.navigation

import kotlinx.serialization.Serializable

/** One class's attendance. Null [day] (`2026-12-24`) and [slot] are today's and the one that comes next. */
@Serializable
data class AttendancePage(
    val classId: String,
    val day: String? = null,
    val slot: Long? = null,
) : SchoolPage {
    override val isTask get() = true
}

/** One class. [name] is drawn at once, and [subjectId] is the subject somebody came from. */
@Serializable
data class ClassPage(
    val classId: String,
    val name: String,
    val subjectId: String? = null,
) : SchoolPage

/** One student, with [name] drawn at once. */
@Serializable
data class StudentPage(
    val personId: String,
    val name: String,
) : SchoolPage

/** A pile of one test's answer sheets, read through the camera. [title] is the test's. */
@Serializable
data class PilePage(
    val assignmentId: String,
    val title: String,
) : SchoolPage {
    override val isTask get() = true
}

/** Asking a whole class, with cards or by a show of hands. [testId] asks a test it was given. */
@Serializable
data class RoomPage(
    val classId: String,
    val className: String,
    val classSubjectId: String? = null,
    val testId: String? = null,
) : SchoolPage {
    override val isTask get() = true
}
