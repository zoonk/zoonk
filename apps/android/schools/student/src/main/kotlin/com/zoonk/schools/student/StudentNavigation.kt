package com.zoonk.schools.student

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.CatchUpPage
import com.zoonk.schools.navigation.CertificatePage
import com.zoonk.schools.navigation.HandedInPage
import com.zoonk.schools.navigation.LessonPage
import com.zoonk.schools.navigation.OwnMarksPage
import com.zoonk.schools.navigation.OwnTestPage
import com.zoonk.schools.navigation.OwnWorkPage
import com.zoonk.schools.navigation.PracticePage
import com.zoonk.schools.navigation.ReadAloudPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.SubjectPage
import com.zoonk.schools.navigation.TalkPage
import com.zoonk.schools.navigation.TestResultPage
import com.zoonk.schools.navigation.TopicPage
import com.zoonk.schools.student.certificates.CertificateScreen
import com.zoonk.schools.student.lesson.LessonScreen
import com.zoonk.schools.student.marks.MyMarksScreen
import com.zoonk.schools.student.marks.TestResultScreen
import com.zoonk.schools.student.practice.PracticeScreen
import com.zoonk.schools.student.reading.ReadAloudScreen
import com.zoonk.schools.student.subjects.HandedInScreen
import com.zoonk.schools.student.subjects.SubjectScreen
import com.zoonk.schools.student.subjects.TopicScreen
import com.zoonk.schools.student.talk.TalkScreen
import com.zoonk.schools.student.tests.OwnTestScreen
import com.zoonk.schools.student.today.CatchUpScreen
import com.zoonk.schools.student.work.OwnWorkScreen

fun EntryProviderScope<NavKey>.studentEntries(
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    entry<CatchUpPage> { CatchUpScreen(app, navigator) }
    entry<CertificatePage> { CertificateScreen(it, app, navigator) }
    entry<LessonPage> { LessonScreen(it, app, navigator) }
    entry<OwnMarksPage> { MyMarksScreen(it, app, navigator) }
    entry<OwnTestPage> { OwnTestScreen(it, app, navigator) }
    entry<OwnWorkPage> { OwnWorkScreen(it, app, navigator) }
    entry<PracticePage> { PracticeScreen(it, app, navigator) }
    entry<ReadAloudPage> { ReadAloudScreen(it, app, navigator) }
    entry<HandedInPage> { HandedInScreen(it, app, navigator) }
    entry<TopicPage> { TopicScreen(it, app, navigator) }
    entry<SubjectPage> { SubjectScreen(it, app, navigator) }
    entry<TalkPage> { TalkScreen(app, navigator) }
    entry<TestResultPage> { TestResultScreen(it, app, navigator) }
}
