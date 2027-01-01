package com.zoonk.android.feature.catalog

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CatalogLesson
import com.zoonk.api.models.CatalogSearchResponse
import com.zoonk.api.models.ChapterResource
import com.zoonk.api.models.CourseCategoryCounts
import com.zoonk.api.models.CourseChapter
import com.zoonk.api.models.CourseResource
import com.zoonk.api.models.CourseResult
import kotlinx.coroutines.CompletableDeferred

const val COURSE = "11111111-1111-4111-8111-111111111111"
const val CHAPTER_ONE = "22222222-2222-4222-8222-222222222221"
const val CHAPTER_TWO = "22222222-2222-4222-8222-222222222222"
private const val LESSON_ONE = "33333333-3333-4333-8333-333333333331"
const val LESSON_TWO = "33333333-3333-4333-8333-333333333332"
private const val LESSON_THREE = "33333333-3333-4333-8333-333333333333"
private const val ORG = "44444444-4444-4444-8444-444444444444"

private const val QUESTION =
    """{"context":null,"guess":true,"kind":"choice","question":"Does the electron circle the nucleus?",
        "options":[{"id":"planet","text":"Yes, like a tiny planet"},{"id":"cloud","text":"No, it's more like a cloud"}]}"""

private fun courseResult(
    id: String,
    title: String,
): CourseResult =
    ApiJson.decodeFromString(
        """{"audience":null,"audienceTwin":false,"description":"A first sentence. A second one.","estimatedMinutes":90,"id":"$id","language":"en",
            "lessonCount":6,"organization":{"id":"$ORG","name":"Zoonk","slug":"zoonk"},"promise":"A first sentence. A second one.","slug":"s","subject":"science",
            "title":"$title"}""",
    )

private fun counts(): CourseCategoryCounts =
    ApiJson.decodeFromString(
        """{"categories":[{"category":"science","courseCount":2},{"category":"math","courseCount":1},{"category":"law","courseCount":0}],"total":3}""",
    )

fun course(): CourseResource =
    ApiJson.decodeFromString(
        """{"audience":null,"categories":["science"],"description":"Atoms, from the inside.","editions":[],"estimatedMinutes":21,"lessonCount":3,"format":"core",
            "generationStatus":"completed","id":"$COURSE","language":"en","levels":[{"level":"overview","written":true}],"listedAsId":null,"quickTestMinutes":2,"slug":"atoms","title":"Atoms",
            "landingPage":{"audience":["Curious people"],"outcomes":["Explain what an atom is"],"valueProposition":"See what matter is made of."},
            "tryLesson":{"chapterTitle":"Inside the atom","lessonId":"$LESSON_TWO","number":2,"screen":$QUESTION},
            "organization":{"id":"$ORG","name":"Zoonk","slug":"zoonk"}}""",
    )

/** An exam's page: it has no chapters of its own. */
fun examCourse(): CourseResource =
    ApiJson.decodeFromString(
        """{"audience":null,"categories":["exams"],"description":"The entrance exam, topic by topic.","editions":[],"estimatedMinutes":0,"lessonCount":0,"format":"exam",
            "generationStatus":"completed","id":"$COURSE","language":"en","levels":[],"listedAsId":null,"quickTestMinutes":2,"slug":"entrance-exam","title":"Entrance Exam",
            "landingPage":null,"tryLesson":null,"organization":{"id":"$ORG","name":"Zoonk","slug":"zoonk"},
            "exam":{"board":"Testing Board","examDate":"2027-03-14","examDateExpected":false,"jobs":[],"noticeUrl":"https://exam.example/guide.pdf","pay":{"amount":22921.71,"currency":"BRL","per":"month"},"worth":[],"lastYear":null,"parts":[
              {"name":"General knowledge","questions":20,"choices":[],"subjects":[
                {"name":"Reading","onlyFor":[],"questions":10,"topics":["Main ideas","Word meaning"]},
                {"name":"Logic","onlyFor":["Accounting"],"questions":10,"topics":["Sets"]}]},
              {"name":"Specific knowledge","questions":40,"subjects":[],"choices":[{"fewest":1,"name":"Specialty","take":1,"options":[
                {"name":"Accounting","onlyFor":[],"questions":40,"topics":["Balance sheets"]},
                {"name":"Law","onlyFor":[],"questions":40,"topics":["Contracts"]}]}]}]}}""",
    )

fun chapters(): List<CourseChapter> =
    listOf(
        chapter(CHAPTER_ONE, "Inside the atom", "overview", 0, listOf(LESSON_ONE to "Inside an atom", LESSON_TWO to "The cloud")),
        chapter(CHAPTER_TWO, "Bonds", "overview", 1, listOf(LESSON_THREE to "Sharing electrons")),
    )

fun chapter(
    id: String,
    title: String,
    level: String,
    position: Int,
    lessons: List<Pair<String, String>>,
): CourseChapter =
    ApiJson.decodeFromString(
        """{"courseId":"$COURSE","description":"${if (title == "Bonds") "How atoms share or transfer electrons to form bonds." else "The nucleus, electrons, and how they make up an atom."}","generationStatus":"completed","id":"$id","language":"en",
            "level":"$level","objectives":["${if (id == CHAPTER_TWO) "Explain how atoms form bonds" else "Name the parts of an atom"}"],"position":$position,"slug":"c","title":"$title","lessonCount":${lessons.size},
            "lessons":[${lessons.joinToString(
            ",",
        ) { (lessonId, lessonTitle) -> """{"estimatedMinutes":7,"id":"$lessonId","slug":"l","title":"$lessonTitle"}""" }}]}""",
    )

private fun chapterResource(id: String): ChapterResource =
    ApiJson.decodeFromString(
        """{"courseId":"$COURSE","description":"d","generationStatus":"completed","id":"$id","language":"en","level":"overview",
            "objectives":[],"position":1,"slug":"c","title":"Bonds",
            "tryLesson":{"chapterTitle":"Bonds","lessonId":"$LESSON_THREE","number":1,"screen":$QUESTION}}""",
    )

private fun catalogLesson(id: String): CatalogLesson =
    ApiJson.decodeFromString(
        """{"description":"Why the planet picture fails.","firstScreen":$QUESTION,"id":"$id","language":"en",
            "summary":{"ideas":[{"text":"The electron is a cloud."}],"shape":"hub"},"title":"The cloud"}""",
    )

class FakeCatalogApi : CatalogApi {
    private val all = (1..5).map { courseResult("55555555-5555-4555-8555-55555555555$it", "Course $it") }
    val reads = mutableListOf<String>()
    var failing = false

    /** Holds the next page's answer until it completes. */
    var nextPageGate: CompletableDeferred<Unit>? = null
    private val course: CourseResource = course()

    /** Whose private course [course] is; the API answers anyone else that it doesn't exist. */
    var owner: String? = null

    private fun readableBy(session: AuthenticatedSession?) {
        if (owner != null && session?.accountId != owner) throw ApiException(ApiError.NotFound)
    }

    override suspend fun categoryCounts(language: String): CourseCategoryCounts {
        reads += "counts:$language"
        return counts()
    }

    override suspend fun courses(
        language: String,
        category: String?,
        cursor: String?,
    ): CoursePage {
        reads += "courses:$language:$category:$cursor"
        if (failing) throw ApiException(ApiError.Network)
        if (cursor != null) nextPageGate?.await()
        val start = cursor?.toInt() ?: 0
        val end = minOf(start + 2, all.size)
        return CoursePage(all.subList(start, end), end.takeIf { it < all.size }?.toString())
    }

    override suspend fun course(
        session: AuthenticatedSession?,
        courseId: String,
    ): CourseResource {
        reads += "course:$courseId"
        readableBy(session)
        return course
    }

    override suspend fun chapters(
        session: AuthenticatedSession?,
        courseId: String,
    ): List<CourseChapter> {
        reads += "chapters:$courseId"
        readableBy(session)
        return chapters()
    }

    override suspend fun chapter(
        session: AuthenticatedSession?,
        chapterId: String,
        courseId: String,
    ): ChapterResource {
        reads += "chapter:$chapterId"
        readableBy(session)
        return chapterResource(chapterId)
    }

    override suspend fun search(
        language: String,
        query: String,
    ): CatalogSearchResponse {
        reads += "search:$language:$query"
        return CatalogSearchResponse(brands = emptyList(), chapters = emptyList(), courses = emptyList(), products = emptyList())
    }

    override suspend fun lesson(
        lessonId: String,
        courseId: String,
    ): CatalogLesson {
        reads += "lesson:$lessonId"
        return catalogLesson(lessonId)
    }

    override suspend fun lessonStarted(
        session: AuthenticatedSession,
        lessonId: String,
    ): Boolean {
        reads += "started:$lessonId"
        return false
    }
}
