package com.zoonk.schools.classes

import com.zoonk.android.ui.format.factsLine
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.api.models.ListClassesOutputClassesInner
import com.zoonk.schools.api.models.ListClassesOutputClassesInnerSubjectsInner
import com.zoonk.schools.ui.readName

/** One line: a class or, for a teacher, one subject of it. */
internal data class ClassRow(
    val classId: String,
    val name: String,
    val students: Int,
    /** How far through its year the subject is. Null where nobody counts it. */
    val progress: Float? = null,
    val subjectId: String? = null,
    val subjectKey: String? = null,
    val subjectName: String? = null,
)

internal data class ClassGroup(
    val name: String?,
    val rows: List<ClassRow>,
)

/** Whoever teaches a class nearly everything has one class, not one for each subject. */
private const val WHOLE_CLASS = 3

/** A teacher sees each subject they teach. Everyone else sees every class, under its grade. As the web's `toClassGroups`. */
internal fun ListClassesOutput.toGroups(
    language: String,
    yours: String,
): List<ClassGroup> {
    val mine =
        classes.flatMap { one ->
            val own = one.subjects.filter { it.isMine }
            if (own.size >= WHOLE_CLASS) return@flatMap listOf(one.toRow().copy(progress = progressOf(own)))
            own.map { subject ->
                one.toRow().copy(
                    progress = progressOf(listOf(subject)),
                    subjectId = subject.id,
                    subjectKey = subject.key,
                    subjectName = nameSubject(subject.key, language),
                )
            }
        }
    val order = grades.withIndex().associate { (index, grade) -> grade.key to index }
    val byGrade =
        classes
            .filter { one -> one.subjects.none { it.isMine } }
            .groupBy { it.gradeKeys }
            .toList()
            .sortedBy { (keys, _) -> keys.minOfOrNull { order[it] ?: Int.MAX_VALUE } ?: Int.MAX_VALUE }
            .map { (keys, inGrade) ->
                val names = grades.filter { it.key in keys }.map { it.name.readName(language, languages) }
                ClassGroup(names.factsLine(), inGrade.map { it.toRow() })
            }
    val own = if (mine.isEmpty()) emptyList() else listOf(ClassGroup(yours.takeIf { byGrade.isNotEmpty() }, mine))
    return own + byGrade
}

private fun ListClassesOutputClassesInner.toRow() = ClassRow(id, name, students.toInt())

/** What a subject is called: the title of a course the class took, or the place's own word. */
private fun ListClassesOutput.nameSubject(
    key: String,
    language: String,
): String = titles[key.substringAfter(':')] ?: subjects.firstOrNull { it.key == key }?.name?.readName(language, languages) ?: key

private fun progressOf(subjects: List<ListClassesOutputClassesInnerSubjectsInner>): Float? {
    val items = subjects.sumOf { it.items }
    return if (items > 0) subjects.sumOf { minOf(it.taught, it.items) }.toFloat() / items.toFloat() else null
}
