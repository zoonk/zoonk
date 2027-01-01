package com.zoonk.android.feature.search

import com.zoonk.api.models.CatalogSearchResponse
import com.zoonk.api.models.PathSyllabus

/** [subject] and [course] below are null when one row already says the name for every chapter found. */
internal data class FoundPlanChapter(
    val id: String,
    val title: String,
    val subject: String?,
)

internal data class FoundCatalogRow(
    val id: String,
    val title: String,
    val courseId: String,
    val isCourse: Boolean,
    val course: String? = null,
)

/** Main's `toPaletteSearchResults`: a course or chapter in both the learner's plan and the catalog is listed once, as the learner's. */
internal class SearchFound(
    query: String,
    syllabus: PathSyllabus?,
    results: CatalogSearchResponse?,
) {
    val subjects =
        syllabus
            ?.subjects
            .orEmpty()
            .filter { matchesSearch(query, "${it.name} ${it.shortName}") }
            .take(MAX_PLAN_SUBJECTS)

    val chapters: List<FoundPlanChapter>

    val catalog: List<FoundCatalogRow>

    init {
        // A chapter whose lessons are still being written has no page yet.
        val matched =
            syllabus?.subjects.orEmpty().flatMap { subject ->
                subject.chapters.mapNotNull { chapter ->
                    chapter.chapterId
                        ?.takeIf { matchesSearch(query, chapter.title) }
                        ?.let { FoundPlanChapter(it.toString(), chapter.title, subject.shortName) }
                }
            }
        val shown = matched.take(MAX_PLAN_CHAPTERS)
        val subjectNames = subjects.flatMap { listOf(it.name, it.shortName) }.map(::normalizeSearch).toSet()
        chapters = if (isSaidOnce(shown.mapNotNull { it.subject }, subjectNames)) shown.map { it.copy(subject = null) } else shown

        val inPlan = matched.map { it.id }.toSet()
        val longQuery = normalizeSearch(query).length >= MIN_DESCRIPTION_QUERY_LENGTH
        val courses = results?.courses.orEmpty().filter { normalizeSearch(it.title) !in subjectNames }
        val catalogChapters =
            results?.chapters.orEmpty().filter {
                it.id.toString() !in inPlan && (longQuery || matchesSearch(query, it.title))
            }
        val saidOnce = isSaidOnce(catalogChapters.map { it.courseTitle }, subjectNames + courses.map { normalizeSearch(it.title) })

        catalog =
            (
                courses.map { FoundCatalogRow(it.id.toString(), it.title, it.id.toString(), isCourse = true) } +
                    catalogChapters.map {
                        FoundCatalogRow(
                            it.id.toString(),
                            it.title,
                            it.courseId.toString(),
                            isCourse = false,
                            course = it.courseTitle.takeUnless { saidOnce },
                        )
                    }
                // The ones whose title says what was typed come first.
            ).sortedByDescending { matchesSearch(query, it.title) }
    }
}

/** A name every row shares is said once by its own row; rows from different courses or subjects keep theirs, which tells them apart. */
private fun isSaidOnce(
    details: List<String>,
    names: Set<String>,
): Boolean = details.map(::normalizeSearch).toSet().singleOrNull() in names

private const val MAX_PLAN_SUBJECTS = 4
private const val MAX_PLAN_CHAPTERS = 6
private const val MIN_DESCRIPTION_QUERY_LENGTH = 5
