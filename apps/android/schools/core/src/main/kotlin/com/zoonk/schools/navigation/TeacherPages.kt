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

interface ClassDestination : SchoolPage

/** One class. [name] is drawn at once, and [subjectId] is the subject somebody came from. */
@Serializable
data class ClassPage(
    val classId: String,
    val name: String,
    val subjectId: String? = null,
) : ClassDestination

@Serializable
data class ClassWorkPage(
    val page: ClassPage,
) : ClassDestination

/** One student, with [name] drawn at once. */
@Serializable
data class StudentPage(
    val personId: String,
    val name: String,
) : ClassDestination

/** A pile of one test's answer sheets, read through the camera. [title] is the test's. */
@Serializable
data class PilePage(
    val assignmentId: String,
    val title: String,
) : SchoolPage {
    override val isTask get() = true
}

/** Asking a whole class, with cards or by a show of hands. [testId] asks a test it was given, and [skillId] starts on one skill. */
@Serializable
data class RoomPage(
    val classId: String,
    val className: String,
    val classSubjectId: String? = null,
    val testId: String? = null,
    val skillId: String? = null,
) : SchoolPage {
    override val isTask get() = true
}

/** Writing to families: of one class, starting with [personId]'s, or of a whole school when [classId] is null. */
@Serializable
data class NewMessagePage(
    val schoolId: String,
    val classId: String? = null,
    val personId: String? = null,
) : SchoolPage

/** A message that went to many, by any of its deliveries: who read it and what they answered. */
@Serializable
data class SentMessagePage(
    val deliveryId: String,
) : SchoolPage

/** The times a teacher offers families of one school. */
@Serializable
data class MeetingsPage(
    val schoolId: String,
) : SchoolPage
