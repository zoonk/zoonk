package com.zoonk.schools.classes

import com.zoonk.android.ui.format.factsLine
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.api.models.ListClassesOutputClassesInnerNext
import com.zoonk.schools.ui.readName

/** One class of the list. */
internal data class ClassRow(
    val classId: String,
    val name: String,
    val teachers: String? = null,
    /** When its teacher has it next. */
    val next: ListClassesOutputClassesInnerNext? = null,
)

internal data class ClassGroup(
    val name: String?,
    val rows: List<ClassRow>,
    /** Somebody's own classes, not a grade of the school's. */
    val isMine: Boolean = false,
)

private const val MOST_TEACHERS = 3

/** A teacher sees their classes with what they teach there. Everyone else sees every class, under its grade. As the web's `toClassGroups`. */
internal fun ListClassesOutput.toGroups(
    language: String,
    /** Over someone's own classes, when the school's others are under them. */
    yours: String,
    /** What a class with no teacher says. */
    nobody: String,
): List<ClassGroup> {
    val (own, others) = classes.partition { one -> one.subjects.any { it.isMine } }
    val mine = own.map { ClassRow(it.id, it.name, next = it.next) }
    val order = grades.withIndex().associate { (index, grade) -> grade.key to index }
    val byGrade =
        others
            .groupBy { it.gradeKeys }
            .toList()
            .sortedBy { (keys, _) -> keys.minOfOrNull { order[it] ?: Int.MAX_VALUE } ?: Int.MAX_VALUE }
            .map { (keys, inGrade) ->
                // A university has one, which tells no class from another.
                val names = grades.filter { grades.size > 1 && it.key in keys }.map { it.name.readName(language, languages) }
                val rows = inGrade.map { ClassRow(it.id, it.name, nameSome(it.teachers).ifEmpty { nobody }) }
                ClassGroup(names.factsLine().ifEmpty { null }, rows)
            }
    return listOfNotNull(ClassGroup(yours.takeIf { byGrade.isNotEmpty() }, mine, isMine = true).takeIf { mine.isNotEmpty() }) + byGrade
}

private fun nameSome(names: List<String>): String {
    val more = names.size - MOST_TEACHERS
    return names.take(MOST_TEACHERS).joinToString() + if (more > 0) " +$more" else ""
}
