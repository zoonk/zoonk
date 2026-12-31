package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandCourseProduct
import com.zoonk.api.models.BrandTopic
import com.zoonk.api.models.CompanyCourse
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Locale
import java.util.UUID
import com.zoonk.api.models.LanguageLevelTestResultResultNextLesson as CourseLesson

/** What a company's page teaches, found in the words someone types, as main's `find-courses.test.ts` finds them. */
class FindCoursesTest {
    private val lumen = BrandCourseProduct(id("Lumen"), "Lumen", "lumen")
    private val business = BrandTopic(id("business"), "Business")
    private val exams = BrandTopic(id("exams"), "Exams")
    private val languages = BrandTopic(id("languages"), "Languages")

    private val notes = course("Why you blank on what you studied", "Rereading makes notes feel familiar to you.", topic = exams)
    private val taxi =
        lesson("Catch what the taxi driver just said", listOf("Hear the fare", "Ask for a receipt"), languages, "Read the **meter**.")
    private val price =
        course("Set your price without copying a competitor", "Your competitor’s price covers their rent, not yours.", topic = business)
    private val plan = course("Turn your goal into a plan", "Leave out what you know.")
    private val book = course("Put that book to work", "Read for one decision.", topic = business)
    private val all =
        listOf(
            notes,
            taxi,
            price,
            plan,
            course("Words you’ll never say", "Learn it inside a sentence.", topic = languages),
            book,
            course("A practice exam under real time", "Turn on the clock.", topic = exams),
            course("Practice a real conversation", "Say it out loud.", topic = languages),
            course("Fit your slides on one page", "Keep it to one page.", topic = exams),
        )
    private val topics = listOf(business, exams, languages)
    private val index = CourseIndex(all, topics, Locale.ENGLISH)

    @Test
    fun aWholeSentenceFindsTheCourseAboutItNotEveryOneThatSaysYour() {
        assertEquals(listOf(price), index.find("set a price for your cakes"))
    }

    @Test
    fun aLessonATopicAProductAndHalfAWordFindACourse() {
        assertEquals(listOf(taxi), index.find("receipt"))
        assertEquals(listOf(taxi), index.find("meter"))
        assertEquals(emptyList<PageEntry>(), index.find("meteorite"))
        assertEquals(setOf(price, book), index.find("business").toSet())
        assertEquals(all.size, index.find("lumen").size)
        assertEquals(listOf(taxi), index.find("rece or taxi"))
        assertEquals(listOf(price), index.find("compet"))
        assertEquals(emptyList<PageEntry>(), index.find("fix my bicycle"))
    }

    @Test
    fun aWordIsFoundUnderOtherEndingsInEachLanguage() {
        assertFinds("ja", "値段", "値段の決め方", "タクシーで話す")
        assertFinds("pt", "cartões para comprar", "Compre sem usar o cartão", "Guarde para viajar")
        assertFinds("en", "why does my lamp flicker", "Stop a lamp that flickers", "Hang a lamp from a hook")
        assertFinds("it", "pulire il paralume", "Pulisci i paralumi di stoffa", "Appendi il lampadario")
        assertFinds("ko", "복도가 어두워요", "밤에 복도를 밝히기", "전구를 갈기")
        assertFinds("pl", "wymiana żarówek", "Wymieniaj żarówki raz na lata", "Powieś żyrandol")
    }

    @Test
    fun aShortNameAndOneWithSymbolsFindOnlyTheirCourse() {
        listOf(
            Triple("en", "AI", "Write with AI"),
            Triple("en", "Go", "Build servers in Go"),
            Triple("en", "car", "Repair a car"),
            Triple("fr", "car", "Louer un car"),
            Triple("fr", "C++", "Les pointeurs en C++"),
            Triple("en", "learn C#", "Classes in C#"),
        ).forEach { (language, words, title) ->
            assertEquals(words, listOf(title), titles(language, words, "How to sing", "Drawing in C", title))
        }
    }

    @Test
    fun aSentencesSmallWordIsFoundOnlyWhole() {
        val found = titles("en", "aftercare", "Rest after a run", "Aftercare for tattoos")
        assertEquals(listOf("Aftercare for tattoos"), found)
    }

    @Test
    fun whatMostOfAPageIsAboutStillFindsIt() {
        val gym = arrayOf("Lift at the gym", "Rest at the gym", "Eat before the gym", "Join a gym")
        assertEquals(gym.size, titles("en", "my gym", *gym).size)
        assertEquals(emptyList<String>(), titles("en", "learn to play the guitar", *gym))
    }

    @Test
    fun topicsComeWithEnoughLessonsAndOnlyWithSomethingInThem() {
        assertEquals(emptyList<CourseTopic>(), courseTopics(all.take(7), topics))

        val shown = courseTopics(all, topics + BrandTopic(id("empty"), "Empty"))
        assertEquals(listOf("business", "exams", "languages"), shown.map { it.slug })
    }

    @Test
    fun topicsThatReadAlikeHaveAddressesOfTheirOwn() {
        listOf(listOf("Work", "Exams!", "Exams"), listOf("Work 2", "Work 3", "Work")).forEach { names ->
            val slugs = courseTopics(all, topics.zip(names) { topic, name -> topic.copy(name = name) }).map { it.slug }
            assertEquals(slugs, slugs.distinct())
        }
    }

    private fun assertFinds(
        language: String,
        words: String,
        title: String,
        other: String,
    ) = assertEquals(title, titles(language, words, other, title).firstOrNull())

    private fun titles(
        language: String,
        words: String,
        vararg titles: String,
    ) = CourseIndex(titles.map { course(it) }, emptyList(), Locale.forLanguageTag(language)).find(words).map { it.title }

    private fun course(
        title: String,
        line: String = "",
        topic: BrandTopic? = null,
    ) = PageEntry.Course(
        BrandCourse(
            id = id(title),
            imageUrl = null,
            lessonCount = null,
            line = line,
            product = lumen,
            slug = title,
            title = title,
            topicId = topic?.id,
        ),
    )

    private fun lesson(
        title: String,
        lessons: List<String>,
        topic: BrandTopic,
        words: String = "",
    ) = PageEntry.Lesson(
        CompanyCourse(
            cover = null,
            id = id(title),
            kind = CompanyCourse.Kind.HOW_TO,
            language = "en",
            lessons = lessons.map { CourseLesson(id(it), it) },
            minutes = 2,
            product = lumen,
            slug = title,
            title = title,
            topicId = topic.id,
            words = words,
        ),
    )

    private fun id(name: String): UUID = UUID.nameUUIDFromBytes(name.toByteArray())
}
