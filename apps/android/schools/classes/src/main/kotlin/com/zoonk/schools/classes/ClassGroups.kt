package com.zoonk.schools.classes

import com.zoonk.android.ui.format.factsLine
import com.zoonk.schools.api.models.ListClassesOutput
import com.zoonk.schools.api.models.ListClassesOutputClassesInner
import com.zoonk.schools.api.models.ListClassesOutputClassesInnerNext
import com.zoonk.schools.ui.readName

/** One class of the list. */
internal data class ClassRow(
    val classId: String,
    val name: String,
    /** What a teacher has there, or for whoever runs the school, who teaches it. */
    val about: String?,
    val students: Int,
    /** When its teacher has it next. */
    val next: ListClassesOutputClassesInnerNext? = null,
)

internal data class ClassGroup(
    val name: String?,
    val rows: List<ClassRow>,
)

private const val WHOLE_CLASS = 3
private const val MOST_TEACHERS = 3

/** What somebody teaches in a class. Whoever teaches it nearly everything has the class, and no list of subjects. */
internal fun nameTaught(names: List<String>): String? = names.takeIf { it.size in 1 until WHOLE_CLASS }?.joinToString()

/** A teacher sees their classes with what they teach there. Everyone else sees every class, under its grade. As the web's `toClassGroups`. */
internal fun ListClassesOutput.toGroups(
    language: String,
    /** Over someone's own classes, when the school's others are under them. */
    yours: String,
    /** What a class with no teacher says. */
    nobody: String,
): List<ClassGroup> {
    val (own, others) = classes.partition { one -> one.subjects.any { it.isMine } }
    val mine =
        own.map { one ->
            val taught = one.subjects.filter { it.isMine }.map { nameSubject(it.key, language) }
            one.toRow(nameTaught(taught)).copy(next = one.next)
        }
    val order = grades.withIndex().associate { (index, grade) -> grade.key to index }
    val byGrade =
        others
            .groupBy { it.gradeKeys }
            .toList()
            .sortedBy { (keys, _) -> keys.minOfOrNull { order[it] ?: Int.MAX_VALUE } ?: Int.MAX_VALUE }
            .map { (keys, inGrade) ->
                // A university has one, which tells no class from another.
                val names = grades.filter { grades.size > 1 && it.key in keys }.map { it.name.readName(language, languages) }
                ClassGroup(names.factsLine().ifEmpty { null }, inGrade.map { it.toRow(nameSome(it.teachers).ifEmpty { nobody }) })
            }
    return listOfNotNull(ClassGroup(yours.takeIf { byGrade.isNotEmpty() }, mine).takeIf { mine.isNotEmpty() }) + byGrade
}

private fun ListClassesOutputClassesInner.toRow(about: String?) = ClassRow(id, name, about, students.toInt())

private fun nameSome(names: List<String>): String {
    val more = names.size - MOST_TEACHERS
    return names.take(MOST_TEACHERS).joinToString() + if (more > 0) " +$more" else ""
}

/** What a subject is called: the title of a course the class took, or the place's own word. */
private fun ListClassesOutput.nameSubject(
    key: String,
    language: String,
): String = titles[key.substringAfter(':')] ?: subjects.firstOrNull { it.key == key }?.name?.readName(language, languages) ?: key
