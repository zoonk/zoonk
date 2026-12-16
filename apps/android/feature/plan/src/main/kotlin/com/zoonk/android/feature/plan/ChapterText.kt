package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.api.models.PathChapter

/** Core leaves the title empty for lessons being written in the goal's own course. */
@Composable
internal fun chapterTitle(chapter: PathChapter): String =
    when {
        chapter.skills.isNotEmpty() -> pluralStringResource(R.plurals.plan_skills_you_know, chapter.skills.size, chapter.skills.size)
        chapter.title.isNotEmpty() -> chapter.title
        else -> stringResource(R.string.plan_more_lessons)
    }

@Composable
internal fun chapterLine(chapter: PathChapter): String? =
    when {
        chapter.writing && chapter.far -> farTopicLine(chapter.lessonsTotal.toInt())
        chapter.testedOut && chapter.skills.isEmpty() -> stringResource(R.string.plan_skipped_known)
        chapter.deeper -> stringResource(R.string.plan_going_deeper)
        else -> null
    }

/** Main's far topic line: about how many lessons it holds. */
@Composable
internal fun farTopicLine(lessons: Int?): String? = lessons?.let { pluralStringResource(R.plurals.plan_far_lessons, it, it) }

@Composable
internal fun lessonsDoneSpoken(
    done: Long,
    total: Long,
): String = pluralStringResource(R.plurals.plan_lessons_done_of, total.toInt(), done.toInt(), total.toInt())
