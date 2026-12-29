package com.zoonk.android.feature.brands

/**
 * Main's `filler-words.ts`: words a sentence is held together with, in each language of the app, without accents. They say
 * nothing about what someone wants to do. A language's own only: "car" is French for "because".
 */
internal val FILLER_WORDS: Map<String, Set<String>> =
    mapOf(
        "de" to
            words(
                "aber alle als am an auch auf aus bei beim bin bis da damit dann das dass dein deine dem den der des die dir " +
                    "doch du ein eine einem einen einer er es fur ganz hab habe haben hat ich ihr im immer in ist ja kann kein " +
                    "keine man mehr mein meine meinem meinen mich mir mit mochte muss nach nicht noch nur oder ohne schon sehr " +
                    "sein sich sie sind so uber um und uns vom von vor war was wenn wer wie will wir wird wo zu zum zur zwischen",
            ),
        "en" to
            words(
                "a about after all am an and any anyone are as at be been before but by can could did do does don for from " +
                    "get had has have how i if in into is it its just like make me more my need no not of off on once one or our " +
                    "out so some still than that the their them then there they this to too up use want was we what when where " +
                    "which who why will with without would you your",
            ),
        "es" to
            words(
                "al algo como con cual cuando de del desde donde el ella ellos en entre es esa ese eso esta este esto hace " +
                    "hacer hasta hay la las le lo los mas mi mis mucho muy ni no nos o para pero por porque puedo que quien " +
                    "quiero se ser si sin sobre son soy su sus tan tener tengo todo todos tu tus un una unas uno unos y ya yo",
            ),
        "fr" to
            words(
                "a ai apres au aussi aux avant avec avoir ca car ce ces cette chez comme comment d dans de des dois donc du " +
                    "elle en est et etre eu faire fait il ils j je l la le les leur lui ma mais me meme mes moi mon ne nos notre " +
                    "on ou par pas peu peux plus pour pourquoi qu quand que quel quelle qui s sa sans se ses si son sont sous sur " +
                    "t ta te tes toi ton tous tout tres tu un une veux vos votre vous y",
            ),
        "it" to
            words(
                "a ad ai al alla alle anche c che chi ci come con cosa cui da dal dalla de degli dei del della delle di dopo " +
                    "dove e ed era essere fare gli ha ho i il in io l la le lo ma me mi mia mie miei mio molto nei nel nella no " +
                    "noi non o ogni per perche piu poi posso prima qual quale quando quanto quella quello questa questo se senza " +
                    "si sia sono su sua sul sulla suo ti tra tu tua tuo tutti tutto un una uno voglio",
            ),
        "ja" to
            words(
                "が から こと この した して しない する せる その た たい たら だ て で です と とき な ない なる に の は へ ほど ます まで も もの や より を ん 方 時",
            ),
        "ko" to
            words(
                "것 것을 그 나 내 너무 는 더 때 를 수 싶어요 쓸 안 어떻게 에 왜 은 을 이 있어요 저 좀 제 하고 하기 하는 해요",
            ),
        "pl" to
            words(
                "a aby albo ale bez bo by byc co czy dla dlaczego do go i ich ile ja jak jako jest jestem jeszcze juz kiedy " +
                    "kto ktory ma mam mi mnie moge moj moja moje moze na nad nie niz o od on ona po pod przed przez przy raz sa " +
                    "sam sie sobie ta tak tam te tego ten to tu ty tylko u w we z za ze zeby",
            ),
        "pt" to
            words(
                "a ao aos as ate com como da das de dela dele do dos e ela ele em era essa esse esta estao estar este eu faz " +
                    "fazer foi isso isto ja la mais mas me mesmo meu meus minha minhas muito na nao nas nem no nos nossa nosso o " +
                    "os ou para pela pelo pode por porque posso pra pro qual quando que quem quero se sem ser seu seus so sou sua " +
                    "suas tambem tem tenho ter tudo um uma umas uns vai voce",
            ),
        "tr" to
            words(
                "acaba ama bana ben beni benim bir biraz bu bunu cok da daha de degil diye en gibi hem icin ile ise istiyorum " +
                    "kadar ki mi mu nasil ne neden nerede o olarak olan onu sen senin siz sonra su var ve veya ya yok",
            ),
    )

private fun words(list: String): Set<String> = list.split(" ").toSet()
