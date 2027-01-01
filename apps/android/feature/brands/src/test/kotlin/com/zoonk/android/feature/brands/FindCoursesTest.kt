package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandCourseProduct
import com.zoonk.api.models.BrandTopic
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyCourseChapter
import com.zoonk.api.models.CompanyCourseLesson
import com.zoonk.api.models.LessonCover
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Locale
import java.util.UUID

class FindCoursesTest {
    private val lumen = BrandCourseProduct(id("Lumen"), "Lumen", "lumen")
    private val business = BrandTopic(id("business"), "Business")
    private val exams = BrandTopic(id("exams"), "Exams")
    private val languages = BrandTopic(id("languages"), "Languages")

    private val notes = course("Why you blank on what you studied", "Rereading makes notes feel familiar to you.", topic = exams)
    private val taxi = lesson("Catch what the taxi driver just said", "Read the meter and ask for a receipt.", languages)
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
        assertEquals(listOf(price), index.entries("set a price for your cakes"))
    }

    @Test
    fun aLessonATopicAProductAndHalfAWordFindACourse() {
        assertEquals(listOf(taxi), index.entries("receipt"))
        assertEquals(listOf(taxi), index.entries("meter"))
        assertEquals(emptyList<PageEntry>(), index.entries("meteorite"))
        assertEquals(setOf(price, book), index.entries("business").toSet())
        assertEquals(all.size, index.find("lumen").size)
        assertEquals(listOf(taxi), index.entries("rece or taxi"))
        assertEquals(listOf(price), index.entries("compet"))
        assertEquals(emptyList<PageEntry>(), index.entries("fix my bicycle"))
    }

    @Test
    fun aLessonInsideACourseIsFoundByWhatItSaysAndByItsCourse() {
        val hall = companyCourse("Light a hall", listOf("Pick a bulb", "Hang the lamp"))
        val entries = companyEntries(listOf(hall), mapOf(id("Hang the lamp") to said("Turn the breaker off.")))
        val hallIndex = CourseIndex(entries, emptyList(), Locale.ENGLISH)

        assertEquals(listOf("Hang the lamp"), hallIndex.entries("breaker").map { it.title })
        assertEquals("Light a hall", hallIndex.entries("hall").first().title)
        assertEquals(3, hallIndex.find("hall").size)
    }

    @Test
    fun whatAScreenSaysIsFoundAndNeverByAWordThatOnlyStartsAlike() {
        val index =
            lessons(
                "pt",
                "Ligue para alugar" to said("Você só precisa falar."),
                "Corrija um erro" to said("Ele volta em três dias."),
            )

        assertEquals(listOf("Ligue para alugar"), index.entries("falar").map { it.title })
        assertEquals(emptyList<PageEntry>(), index.entries("preço"))
    }

    @Test
    fun whatALessonSaysAboutItShowsBeforeTheOnesThatOnlyHaveItInTheirCode() {
        val index =
            lessons(
                "en",
                "Send one" to said("This sends it.", code = "timeout 30"),
                "Wait less" to said("A timeout of 30 seconds stops it."),
                "Pick a timeout" to said("Half a minute is plenty."),
            )

        assertEquals(
            listOf("Pick a timeout" to null, "Wait less" to "A timeout of 30 seconds stops it."),
            index.find("timeout").map { it.entry.title to it.line },
        )
        assertEquals(listOf("Send one" to null), index.find("sends").map { it.entry.title to it.line })
    }

    @Test
    fun whatSaysItWordForWordIsFoundFirst() {
        val courses =
            listOf(
                course("Code review", "An agent that reads your code"),
                course("Build a site", "A shop online. No code needed"),
            )

        assertEquals("Build a site", CourseIndex(courses, emptyList(), Locale.ENGLISH).entries("no code").first().title)
    }

    @Test
    fun aLessonThatSaysItWordForWordIsFoundBesideACourseThatNeedsIt() {
        val asks =
            companyCourse("Ask a model", listOf("Write to it", "Read its answer"), line = "Talk to one", needs = "You need an API key")
        val alone = listOf("Email your buyers", "Press a key").map { companyCourse(it, listOf(it)) }
        val said =
            mapOf(
                id("Email your buyers") to said("Make a key next.", "Copy the API key it shows."),
                id("Press a key") to said("Any key goes on."),
            )
        val index = CourseIndex(companyEntries(listOf(asks) + alone, said), emptyList(), Locale.ENGLISH)

        assertEquals(
            listOf("Ask a model" to "You need an API key", "Email your buyers" to "Copy the API key it shows."),
            index.find("api key").map { it.entry.title to it.line },
        )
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
    ) = CourseIndex(titles.map { course(it) }, emptyList(), Locale.forLanguageTag(language)).entries(words).map { it.title }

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
        said: String,
        topic: BrandTopic,
    ) = companyEntries(listOf(companyCourse(title, listOf(title), topic)), mapOf(id(title) to said(said))).single()

    private fun lessons(
        language: String,
        vararg said: Pair<String, SaidInLesson>,
    ) = CourseIndex(
        companyEntries(
            said.map { (title) ->
                companyCourse(title, listOf(title))
            },
            said.associate { (title, words) -> id(title) to words },
        ),
        emptyList(),
        Locale.forLanguageTag(language),
    )

    private fun companyCourse(
        title: String,
        lessons: List<String>,
        topic: BrandTopic? = null,
        line: String? = null,
        needs: String? = null,
    ) = CompanyCourse(
        chapters = listOf(CompanyCourseChapter(id("$title, chapter"), lessons.map { CompanyCourseLesson(id(it), it, it) }, title)),
        cover = LessonCover(icon = null, picture = null),
        id = id("$title, course"),
        kind = CompanyCourse.Kind.HOW_TO,
        language = "en",
        line = line,
        minutes = 2,
        needs = needs,
        opening = null,
        product = lumen,
        slug = title,
        title = title,
        topicId = topic?.id,
    )

    private fun said(
        vararg lines: String,
        code: String = "",
    ) = SaidInLesson(code.toWords(), lines.toList(), lines.flatMap { it.toWords() }.toSet())

    private fun String.toWords() = lowercase().split(Regex("[^\\p{L}\\p{N}]+")).filter(String::isNotEmpty).toSet()

    private fun CourseIndex.entries(words: String) = find(words).map { it.entry }

    private fun id(name: String): UUID = UUID.nameUUIDFromBytes(name.toByteArray())
}
