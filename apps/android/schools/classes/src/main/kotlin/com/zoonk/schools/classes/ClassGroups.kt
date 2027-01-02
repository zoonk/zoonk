package com.zoonk.schools.classes

import com.zoonk.android.ui.format.factsLine
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.ui.nameSome
import com.zoonk.schools.ui.readName
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

/** One class of the list. */
internal data class ClassRow(
    val classId: String,
    val name: String,
    val teachers: String? = null,
    /** When its teacher has it next, by its school's clock. */
    val day: LocalDate? = null,
    val starts: String? = null,
    val schoolId: String? = null,
)

internal data class ClassGroup(
    val name: String?,
    val rows: List<ClassRow>,
)

/** A teacher's classes in every school of theirs, the one that's next first. Until their day is read, those of this school. */
internal fun listOwnClasses(
    list: ListClassesOutput,
    day: ListTodayOutput?,
): List<ClassRow> =
    day?.classes?.map { ClassRow(it.classId, it.className, null, it.next?.day?.toJavaLocalDate(), it.next?.starts, it.schoolId) }
        ?: list.classes
            .filter { one -> one.subjects.any { it.isMine } }
            .map { ClassRow(it.id, it.name, null, it.next?.day?.toJavaLocalDate(), it.next?.starts) }

/** The school's other classes, under their grade, as the web's `nameGrades`. */
internal fun ListClassesOutput.toGroups(
    language: String,
    /** What a class with no teacher says. */
    nobody: String,
): List<ClassGroup> {
    val order = grades.withIndex().associate { (index, grade) -> grade.key to index }
    return classes
        .filterNot { one -> one.subjects.any { it.isMine } }
        .groupBy { it.gradeKeys }
        .toList()
        .sortedBy { (keys, _) -> keys.minOfOrNull { order[it] ?: Int.MAX_VALUE } ?: Int.MAX_VALUE }
        .map { (keys, inGrade) ->
            // A university has one, which tells no class from another.
            val names = grades.filter { grades.size > 1 && it.key in keys }.map { it.name.readName(language, languages) }
            val rows = inGrade.map { ClassRow(it.id, it.name, nameSome(it.teachers).ifEmpty { nobody }) }
            ClassGroup(names.factsLine().ifEmpty { null }, rows)
        }
}
