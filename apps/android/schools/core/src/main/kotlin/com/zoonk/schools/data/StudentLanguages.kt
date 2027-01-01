package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.MutationResult
import com.zoonk.schools.api.models.CheckLanguageStartInput
import com.zoonk.schools.api.models.CheckLanguageStartOutput
import com.zoonk.schools.api.models.LanguageLevelTestAnswerInput
import com.zoonk.schools.api.models.ReviewLanguageWordsInput
import com.zoonk.schools.api.models.ReviewLanguageWordsInputAnswer
import com.zoonk.schools.api.models.ReviewLanguageWordsOutput
import com.zoonk.schools.api.models.SeeMyLanguageInput
import com.zoonk.schools.api.models.SeeMyLanguageOutput
import java.util.UUID

class StudentLanguages(
    private val api: SchoolsClients,
    private val cache: AppCache,
) {
    private val work = setOf(SchoolDomain.OwnWork)
    val lessons =
        cache.keyed<SeeMyLanguageInput, SeeMyLanguageOutput>(Audience.SignedIn, work) { session, course ->
            api.ask(session) { learning.seeMyLanguage(course) }.data
        }

    suspend fun placement(
        course: SeeMyLanguageInput,
        answer: LanguageLevelTestAnswerInput?,
    ): MutationResult<CheckLanguageStartOutput> =
        cache.mutate { session ->
            val input = CheckLanguageStartInput(classSubjectId = course.classSubjectId, courseId = course.courseId, answer = answer)
            val result = api.ask(session) { learning.checkLanguageStart(input, UUID.randomUUID()) }.data
            if (result.question == null) cache.invalidate(work)
            result
        }

    suspend fun review(
        course: SeeMyLanguageInput,
        opener: Boolean,
        answer: ReviewLanguageWordsInputAnswer?,
    ): MutationResult<ReviewLanguageWordsOutput> =
        cache.mutate { session ->
            val input =
                ReviewLanguageWordsInput(
                    classSubjectId = course.classSubjectId,
                    courseId = course.courseId,
                    opener = opener,
                    answer = answer,
                )
            val result = api.ask(session) { learning.reviewLanguageWords(input, UUID.randomUUID()) }.data
            if (result.question == null) lessons[course].invalidate()
            result
        }
}
