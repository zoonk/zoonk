/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const tr: LanguageWords = {
  chapters: {
    firstChords: { description: "Birkaç notayı aynı anda çal", title: "İlk akorlar" },
    firstSounds: { description: "Rahatça yerleş ve ilk notalarını çal", title: "İlk sesler" },
    firstTune: {
      description: "Uzun ve kısa notalar, bir de Beethoven ezgisi",
      title: "İlk ezgiler",
    },
    inTime: { description: "Yavaştan hızlıya ritmi koru", title: "Ritimde" },
    more: { description: "Büyük şarkılar için gereken son sesler", title: "Daha çok ses" },
    twoThings: {
      description: "Daha çok şarkının kapısını açan yeni hareketler",
      title: "Bir adım öte",
    },
    wholePiece: { description: "İlk notadan sonuncuya, paylaşmaya hazır", title: "Bütün şarkılar" },
  },
  course: "İlk notalarından baştan sona şarkılara, her seferinde birkaç dakika",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: { text: "Bir şey kaçarsa devam et. Çoğu kişi fark etmez.", title: "Bir nefes al" },
        },
        "first-sound": {
          body: {
            picture: "Bir yayın ucunu yuvarlak biçimde tutan bir el",
            text: "Yayı küçük bir kuş gibi tut. Omuzlarını bırak.",
            title: "Hafifçe tut",
          },
          newThing: {
            text: "En kalın çizgi en kalın telin. Boş halka, parmak yok demek.",
            title: "Bir nota",
          },
        },
        "fourth-note": {
          body: { text: "Biraz kayık duyulursa parmağını azıcık oynat.", title: "Kulağına güven" },
        },
        leaps: {
          body: {
            text: "Tel değiştirirken bütün kolun biraz eğilir. Yay düz kalır.",
            title: "Kolunu eğ",
          },
        },
        "long-and-short": {
          body: {
            text: "Uzun notalarda yavaş çek ki sonuna kadar yetsin.",
            title: "Yayı idareli kullan",
          },
        },
        "second-note": {
          body: {
            text: "Yayı yavaşça ve düz çek. Sesi kendi ağırlığı çıkarır.",
            title: "Düz bir çizgi",
          },
          newThing: {
            text: "Sayılar parmakların, işaret parmağından başlayarak.",
            title: "İkinci bir nota",
          },
        },
        "third-note": {
          body: {
            text: "Küçük çekiçler gibi insinler, sonra gevşesinler.",
            title: "Parmaklarını düşür",
          },
        },
        "two-per-beat": {
          body: { text: "Hızlı notalara ortaya yakın kısa bir çekiş yeter.", title: "Daha az yay" },
        },
      },
      prompt: "Gördüğünü çal.",
    },
    brass: {
      lessons: {
        concert: {
          body: { text: "Bir şey kaçarsa devam et. Çoğu kişi fark etmez.", title: "Bir nefes al" },
        },
        "fifth-note": {
          body: {
            text: "Başta dudakların yorulması normal. Gerektiğinde kısa bir ara ver.",
            title: "Dudaklarını dinlendir",
          },
        },
        "first-sound": {
          body: {
            picture: "Ağızlığa üfleyen birinin yandan görünüşü",
            text: "Dudaklarını kapat ve titreyene kadar üfle. Sonra aynısını ağızlıkta yap.",
            title: "Önce dudaklarını titret",
          },
        },
        leaps: {
          body: {
            text: "Çıkmak için daha hızlı üfle. Dudaklara daha çok bastırmak işe yaramaz.",
            title: "Daha hızlı hava, daha ince nota",
          },
        },
        "long-and-short": {
          body: { text: "Nota boyunca, sonuna kadar üfle.", title: "Hava hep aksın" },
        },
        "second-note": {
          body: {
            text: "Karnın dolsun, omuzların kıpırdamasın. Bol nefes dolgun ses verir.",
            title: "Derinden nefes al",
          },
        },
        "third-note": {
          body: {
            text: "Elin aynı durumda birkaç nota verebilir. Daha hızlı dudaklar daha ince nota verir.",
            title: "Dudakların seçer",
          },
        },
        "two-per-beat": {
          body: { text: "Hava akarken her notayı dilin başlatır.", title: "“Ta-ta” de" },
        },
      },
      prompt: "Gördüğünü çal.",
    },
    frets: {
      lessons: {
        concert: {
          body: { text: "Bir şey kaçarsa devam et. Çoğu kişi fark etmez.", title: "Bir nefes al" },
        },
        "first-chord": {
          body: {
            text: "Onları uçlarına bastır. Başta parmak uçlarının hassaslaşması normal, ağrı değil.",
            title: "Parmaklarını bük",
          },
          newThing: {
            text: "En kalın çizgi en kalın telin, boş halka ise parmak yok demek. Sayılar parmakların, işaret parmağından başlayarak.",
            title: "Aynı anda birkaç nota",
          },
        },
        "first-notes": {
          body: {
            picture:
              "Enstrümanı bir bacağına koymuş, bir eli sapta, öbür eli tellerin üzerinde oturan biri",
            text: "Dik otur ve çalgıyı hafifçe gövdene yasla. Omuzlarını bırak.",
            title: "Bacağına yasla",
          },
          newThing: {
            text: "En kalın çizgi en kalın telin, boş halka ise parmak yok demek. Sayılar parmakların, işaret parmağından başlayarak.",
            title: "Üç nota",
          },
        },
        "fourth-note": {
          body: {
            text: "Sapın arkasında rahat dursun. Sıkı bir el çabuk yorulur.",
            title: "Gevşek başparmak",
          },
        },
        leaps: {
          body: {
            text: "Telleri çeken elin yakında kalsın. Küçük hareketler yeter.",
            title: "Yumuşakça çek",
          },
        },
        steady: {
          body: {
            text: "Parmağının önündeki metal çubuğa yakın dur. Orada daha az güç yeter.",
            title: "Parmak ucunla bas",
          },
        },
        strum: {
          body: {
            text: "Gevşek tut. İşin çoğunu kendi ağırlığı yapar.",
            title: "Kolunu bırak düşsün",
          },
        },
      },
      prompt: "Gördüğünü çal.",
    },
    keys: {
      lessons: {
        concert: {
          body: { text: "Bir şey kaçarsa devam et. Çoğu kişi fark etmez.", title: "Bir nefes al" },
        },
        "first-chord": {
          body: { text: "Tuşlara tek bir tuşmuş gibi aynı anda bas.", title: "Hepsi birden" },
        },
        "first-notes": {
          body: {
            picture: "Parmakları kıvrık, tuşların üzerinde duran bir el",
            text: "Dik otur ve elinde küçük bir top varmış gibi yap. Bileklerin gevşek olsun.",
            title: "Parmaklarını yuvarla",
          },
          newThing: { text: "Sayılar parmakların, başparmaktan başlayarak.", title: "Üç nota" },
        },
        "four-chords": {
          newThing: {
            text: "Bununla yüzlerce şarkının akorları sende.",
            title: "Dörtlünün sonuncusu",
          },
        },
        leaps: {
          body: { text: "Sıçrarken bile parmakların tuşlara yakın kalsın.", title: "Yakın dur" },
        },
        "sixth-note": {
          newThing: { text: "Ona uzanmak için elini biraz aç.", title: "Bir adım daha" },
        },
        steady: {
          body: {
            text: "Tuşu sıradaki notaya kadar basılı tut. Bırakırsan ses kesilir.",
            title: "Bas ve kal",
          },
        },
        strum: {
          canDo: "Her vuruşta bir akor çalmak",
          newThing: {
            text: "Her akor bir vuruşa denk gelir, adım gibi.",
            title: "Bir, iki, üç, dört",
          },
          skill: "Vuruşta akorlar",
          title: "Ritmi koru",
        },
        "strum-twice": {
          bridge: { text: "Tuşlara yakın kal ve hafifçe yaylan.", title: "Gevşek bilek" },
          canDo: "Bir vuruşta akoru iki kez çalmak",
          newThing: { text: "Vuruş aynı kalır. Akor iki kez duyulur.", title: "Vuruş başına iki" },
          result: "Hafif bir yaylanma şarkıyı yürütür.",
          skill: "Hızlı akorlar",
          title: "Vuruş başına iki akor",
        },
      },
      prompt: "Gördüğünü çal.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "Amazing Grace’i söylemek" },
        concert: {
          body: { text: "Bir şey kaçarsa devam et. Çoğu kişi fark etmez.", title: "Bir nefes al" },
          canDo: "Art arda birkaç ezgi söylemek",
        },
        "fifth-note": {
          body: {
            text: "Çenen gevşek olsun. Sıkışırsa daha yumuşak söyle.",
            title: "Zorlamadan yüksek",
          },
        },
        "first-notes": {
          body: {
            picture: "Dik durup şarkı söyleyen, bir eli karnının alt kısmında biri",
            text: "Karnın dolsun, omuzların kıpırdamasın. Zorlaman hiç gerekmez.",
            title: "Dik dur, derinden nefes al",
          },
          bridge: {
            text: "Rahat bir nota mırıldan, oradan başlayalım.",
            title: "Sana kolay gelen yerden başla",
          },
          canDo: "Üç nota ve bir ezginin başını söylemek",
          newThing: {
            text: "Her biri öncekinden biraz daha kalın. Önce dinle, sonra sen söyle.",
            title: "Üç nota",
          },
        },
        "happy-birthday": { canDo: "İyi ki Doğdun’u söylemek" },
        "jingle-bells": { canDo: "Jingle Bells’in nakaratını söylemek" },
        leaps: {
          body: { text: "Sıradaki notayı hayal et, sonra ona git.", title: "Söylemeden önce duy" },
        },
        "long-and-short": {
          body: {
            text: "Ezginin durakladığı yerde sessizce nefes al.",
            title: "Dizeler arasında nefes al",
          },
        },
        "mary-had-a-little-lamb": { canDo: "Kısa bir ezgiyi baştan sona söylemek" },
        "next-notes": { canDo: "İyi ki Doğdun’un başını söylemek" },
        "ode-in-time": { canDo: "Bütün bir ezgiyi ritimde söylemek" },
        "ode-to-joy": { canDo: "Neşeye Övgü’yü söylemek" },
        saints: { canDo: "When the Saints Go Marching In şarkısını söylemek" },
        steady: {
          body: { text: "Ağzını aç ve nefesin sonuna kadar aksın.", title: "“Aa” diye söyle" },
        },
        twinkle: { canDo: "Daha Dün Annemizin şarkısını söylemek" },
        "twinkle-in-time": { canDo: "Aynı ezgiyi yavaş, sonra daha hızlı söylemek" },
        "two-per-beat": {
          body: { text: "Hızlı notalar böyle net ve kolay olur.", title: "“La la la” diye söyle" },
        },
      },
      prompt: "Gördüğünü söyle.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: { text: "Bir şey kaçarsa devam et. Çoğu kişi fark etmez.", title: "Bir nefes al" },
        },
        "fifth-note": {
          body: {
            text: "Başta dudakların yorulması normal. Gerektiğinde kısa bir ara ver.",
            title: "Dudaklarını dinlendir",
          },
        },
        "first-sound": {
          body: {
            picture: "Enstrümanı dudaklarında, iki eliyle tutarak çalan biri",
            text: "Derinden nefes al ve yumuşakça üfle. Yumuşak ve eşit, yüksekten iyidir.",
            title: "İnce, dengeli bir nefes",
          },
        },
        leaps: {
          body: {
            text: "Bazı sıçrayışlar çok parmak oynatır. Hepsi aynı anda gitsin.",
            title: "Hepsi birlikte",
          },
        },
        "long-and-short": {
          body: { text: "Nota boyunca, sonuna kadar üfle.", title: "Hava hep aksın" },
        },
        "second-note": {
          body: {
            text: "Parmaklarının yumuşak yerini kullan. En küçük boşluk bile sesi değiştirir.",
            title: "Boşluk kalmasın",
          },
        },
        "third-note": {
          body: {
            text: "Yerlerinin hemen üstünde beklesinler. Büyük hareketler seni yavaşlatır.",
            title: "Parmakların yakın dursun",
          },
        },
        "two-per-beat": {
          body: { text: "Hava akarken her notayı dilin başlatır.", title: "“Ta-ta” de" },
        },
      },
      prompt: "Gördüğünü çal.",
    },
  },
  instruments: {
    accordion: { aliases: ["tuşlu akordeon", "piyano akordeon"], name: "Akordeon" },
    altoSax: { aliases: ["saksafon", "saksofon", "alto saksofon", "sax"], name: "Alto saksafon" },
    bassGuitar: { aliases: ["bas", "elektro bas"], name: "Bas gitar" },
    bassoon: { aliases: [], name: "Fagot" },
    cello: { aliases: ["çello"], name: "Viyolonsel" },
    clarinet: { aliases: [], name: "Klarnet" },
    doubleBass: { aliases: [], name: "Kontrbas" },
    flute: { aliases: ["flüt"], name: "Yan flüt" },
    frenchHorn: { aliases: [], name: "Korno" },
    guitar: {
      aliases: ["akustik gitar", "elektro gitar", "klasik gitar", "elektrogitar"],
      name: "Gitar",
    },
    mandolin: { aliases: [], name: "Mandolin" },
    oboe: { aliases: [], name: "Obua" },
    piano: { aliases: ["klavye", "dijital piyano", "org", "elektronik org"], name: "Piyano" },
    piccolo: { aliases: ["pikolo"], name: "Pikolo flüt" },
    sopranoSax: { aliases: ["soprano saksofon"], name: "Soprano saksafon" },
    tenorSax: { aliases: ["tenor saksofon"], name: "Tenor saksafon" },
    trombone: { aliases: [], name: "Trombon" },
    trumpet: { aliases: [], name: "Trompet" },
    tuba: { aliases: [], name: "Tuba" },
    ukulele: { aliases: [], name: "Ukulele" },
    viola: { aliases: [], name: "Viyola" },
    violin: { aliases: [], name: "Keman" },
    voice: { aliases: ["şarkı söylemek", "şarkı söyleme", "ses", "vokal"], name: "Şan" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "Bu ezgi acele edilmeyince daha güzel.", title: "Yavaş ve yumuşak" },
      canDo: "Amazing Grace’i çalmak",
      newThing: { text: "Bu ezgi üçer üçer sallanır: bir, iki, üç.", title: "İlk yarıyı dinle" },
      result: "Sesin yavaş ezgilerde büyür.",
      skill: "Amazing Grace",
      title: "Amazing Grace",
    },
    "bass-line": {
      bridge: {
        text: "Öbürleri senin dengeli notalarını izler.",
        title: "Her şeyi sen tutuyorsun",
      },
      canDo: "Bir şarkının kalın partisini çalmak",
      newThing: { text: "Bu notalar şarkıyı alttan taşır.", title: "Kalın parti" },
      result: "Bir grubu bir arada tutan bu partidir.",
      skill: "Bas partisi",
      title: "Bas partisi",
    },
    "change-in-time": {
      bridge: { text: "Parmakların ilerlerken saymaya devam et.", title: "Boş vuruşu kullan" },
      canDo: "Ritmi kaybetmeden akor değiştirmek",
      newThing: { text: "Boş vuruş senin geçişin için var.", title: "Geçiş için bir vuruş" },
      result: "Ritmi korumak kusursuz akordan daha değerli.",
      skill: "Ritimde akor değiştirmek",
      title: "Vuruşta değiştir",
    },
    "chord-song": {
      bridge: { text: "Akorları çalarken ezgiyi içinden duy.", title: "Önce ezgi, sonra akorları" },
      canDo: "Bir şarkının akorlarını çalmak",
      newThing: { text: "Bildiğin ezgiyi iki akor taşır.", title: "Şarkının öbür yarısı" },
      result: "Bu akorların üstüne biri şarkı söyleyebilir.",
      skill: "Bir şarkının akorları",
      title: "Bir ezgiye akorlar",
    },
    concert: {
      bridge: { text: "İstersen dinlemesi için birini çağır.", title: "Art arda dört ezgi" },
      canDo: "Art arda birkaç ezgi çalmak",
      result: "Art arda dört ezgi bir konser eder.",
      skill: "Küçük bir konser",
      title: "İlk konserin",
    },
    "fifth-note": {
      bridge: { text: "Çık, dön ve geri in.", title: "Beşi art arda" },
      canDo: "Beş nota çıkıp geri inmek",
      newThing: { text: "Ünlü bir ezgi için gereken son nota bu.", title: "Beşinci bir nota" },
      result: "Beş nota yüzlerce ezgiye yeter.",
      skill: "Beş nota",
      title: "Beş nota",
    },
    "first-chord": {
      bridge: {
        text: "Parmakların yerini bulurken müzik bekler.",
        title: "İstediğin kadar zaman ayır",
      },
      canDo: "İlk akorunu çalmak",
      newThing: {
        text: "Birlikte bir akor olurlar. Parmaklarını tek tek yerleştir.",
        title: "Aynı anda birkaç nota",
      },
      result: "Parmaklar akoru her gün daha çabuk bulur.",
      skill: "İlk akor",
      title: "İlk akorun",
    },
    "first-notes": {
      bridge: {
        text: "Acele etme. Zoonk seni bekler.",
        title: "Ekranı görebileceğin bir yere koy",
      },
      canDo: "Üç nota ve bir ezginin başını çalmak",
      newThing: { text: "Her birinin bir yeri var. Önce dinle, sonra bul.", title: "Üç nota" },
      result: "Bu üç nota gerçek bir ezginin başı.",
      skill: "İlk notalar",
      title: "İlk notaların",
    },
    "first-sound": {
      bridge: {
        text: "Acele etme. Zoonk seni bekler.",
        title: "Ekranı görebileceğin bir yere koy",
      },
      canDo: "Uzun ve dengeli bir ses çıkarmak",
      newThing: { text: "Bir kez dinle. Aradığın ses bu.", title: "Bir nota" },
      result: "Herkes tek bir uzun sesle başlar.",
      skill: "İlk ses",
      title: "İlk sesin",
    },
    "four-chords": {
      bridge: { text: "Son akordan sonra yine ilkinden başla.", title: "Döne döne" },
      canDo: "Dört akoru dolaşıp baştan başlamak",
      newThing: { text: "Yüzlerce şarkı bu dört akorun etrafında döner.", title: "Ünlü dörtlü" },
      result: "Bu dört akoru artık her yerde duymaya başlayacaksın.",
      skill: "Döngüde dört akor",
      title: "Dört akor, yüzlerce şarkı",
    },
    "fourth-chord": {
      bridge: { text: "İstediğin kadar yavaş git.", title: "Art arda üç akor" },
      canDo: "Üç akoru art arda çalmak",
      newThing: { text: "Acele etme. Parmak parmak ilerle.", title: "Bir şekil daha" },
      result: "Her dönüşünde bu şekil daha çabuk gelir.",
      skill: "Dördüncü akor",
      title: "Dördüncü bir akor",
    },
    "fourth-note": {
      bridge: {
        text: "Yeni nota önce tek başına, sonra bildiğin birinin yanında gelir.",
        title: "Yukarı ve geri",
      },
      canDo: "Dört nota çıkıp geri inmek",
      newThing: { text: "Bildiğin üçünün hemen ardından gelir.", title: "Dördüncü bir nota" },
      result: "Ezgilerin çoğu böyle, adım adım ilerler.",
      skill: "Dördüncü nota",
      title: "Bir nota daha",
    },
    "happy-birthday": {
      bridge: { text: "Parça parça öğren, sonra ritmi koru.", title: "Sıradaki kutlama için" },
      canDo: "İyi ki Doğdun’u çalmak",
      newThing: {
        text: "Bunu ezbere biliyorsun. Büyük sıçrayış sonra gelir.",
        title: "İlk yarıyı dinle",
      },
      result: "Yaklaşan bir doğum günü hep vardır.",
      skill: "İyi ki Doğdun",
      title: "İyi ki Doğdun",
    },
    "hold-and-rest": {
      bridge: { text: "Sessiz bir vuruş da öbürleri kadar sürer.", title: "Boşlukları say" },
      canDo: "Uzun notaları tutmak, suslarda sessiz kalmak",
      newThing: {
        text: "Sus, sessiz bir vuruştur. Saymaya devam et.",
        title: "Sessizlik de sayılır",
      },
      result: "Sessizlik de müziğin parçası.",
      skill: "Uzun notalar ve suslar",
      title: "Tut ve dinlen",
    },
    "jingle-bells": {
      bridge: { text: "İlk yarı yeni bir sonla geri gelir.", title: "Yarısı, sonra hepsi" },
      canDo: "Jingle Bells’in nakaratını çalmak",
      newThing: { text: "Hemen tanıyacaksın. Ona beş nota yetiyor.", title: "İlk yarıyı dinle" },
      result: "Aynı notalar hep geri gelir. Akılda bu yüzden kalır.",
      skill: "Jingle Bells",
      title: "Jingle Bells",
    },
    jump: {
      bridge: {
        text: "Bugün bulacak yeni bir şey yok. Yalnızca sıra değişiyor.",
        title: "Aynı notalar, yeni sıra",
      },
      canDo: "Bir nota atlayıp doğrusuna varmak",
      newThing: {
        text: "İlk notadan sonuncuya geç. Kımıldamadan önce bak.",
        title: "Ortadakinin üstünden",
      },
      result: "Ezgiler hep böyle zıplar.",
      skill: "Nota atlamak",
      title: "Bir nota atla",
    },
    leaps: {
      bridge: { text: "Gözün bu notada değil, sıradakinde olsun.", title: "İleriye bak" },
      canDo: "Kalın bir notadan ince bir notaya sıçramak",
      newThing: {
        text: "Bu notalar komşu değil. Bunu bırakmadan sıradakine bak.",
        title: "Atlaya atlaya",
      },
      result: "İleriye bakınca sıçrayışlar küçülür.",
      skill: "Daha büyük sıçrayışlar",
      title: "Daha büyük sıçrayışlar",
    },
    "left-hand": {
      bridge: { text: "Acemice gelebilir. Bu normal.", title: "Sağ elin dinlensin" },
      canDo: "Sol elle bir ezgi çalmak",
      newThing: { text: "Aynı ezgi, bu kez öbür elle. Orta parmağınla başla.", title: "Öbür el" },
      result: "Her el kendi temposunda öğrenir.",
      skill: "Sol el",
      title: "Sol elin",
    },
    "long-and-short": {
      bridge: {
        text: "Kısalar çabuk geçer. Uzunların acelesi yok.",
        title: "Uzunları bırak sürsün",
      },
      canDo: "Uzun ve kısa notalara kendi süresini vermek",
      newThing: {
        text: "Eski bir Fransız şarkısı. Bazı notalar öbürlerinin iki katı sürer.",
        title: "Bir kez dinle",
      },
      result: "Uzun notalar ezgiye nefes aldırır.",
      skill: "Uzun ve kısa notalar",
      title: "Uzun ve kısa notalar",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "Önce sonu gelir, tek başına.", title: "Baştan sona" },
      canDo: "Kısa bir ezgiyi baştan sona çalmak",
      newThing: {
        text: "Belki bunu daha önce söyledin. Bütün notalarını zaten biliyorsun.",
        title: "Bir kez dinle",
      },
      result: "İlk notadan sonuncuya koca bir ezgi.",
      skill: "İlk ezgi",
      title: "İlk ezgin",
    },
    "more-notes": {
      bridge: {
        text: "Önce tek başına, sonra bildiklerinin arasında gelir.",
        title: "Eskiler ve yeni",
      },
      canDo: "Bildiklerine yeni bir nota eklemek",
      newThing: { text: "Zaten bildiğin birinin yanında durur.", title: "Yeni bir nota" },
      result: "Her yeni nota daha çok ezginin kapısını açar.",
      skill: "Yeni bir nota",
      title: "Yeni bir nota",
    },
    "next-notes": {
      bridge: { text: "Son bölüm İyi ki Doğdun’un başı.", title: "Herkesin bildiği bir şarkı" },
      canDo: "İyi ki Doğdun’un başını çalmak",
      newThing: {
        text: "Bundan sonra sıradaki ezgilerin bütün notaları sende.",
        title: "Neredeyse tamam",
      },
      result: "Sıradaki ezgilerin bütün notaları artık tamam.",
      skill: "İyi ki Doğdun’un başı",
      title: "İyi ki Doğdun’un başı",
    },
    "ode-in-time": {
      bridge: { text: "Bir nota kaçarsa sıradakinde katıl.", title: "Devam et" },
      canDo: "Bütün bir ezgiyi ritimde çalmak",
      newThing: {
        text: "İlk nota biraz daha uzun kalır. Sonraki hızlıdır.",
        title: "Bir uzun, bir kısa",
      },
      result: "Onu müzik yapan, devam etmektir.",
      skill: "Ritimde bir ezgi",
      title: "Neşeye Övgü, ritimde",
    },
    "ode-to-joy": {
      bridge: {
        text: "İki yarı neredeyse aynı. Yalnızca sonu değişir.",
        title: "Yarısı, yarısı, sonra hepsi",
      },
      canDo: "Neşeye Övgü’yü çalmak",
      newThing: {
        text: "Beethoven’ın ezgisi yalnızca bildiğin beş notayı kullanır.",
        title: "İlk yarıyı dinle",
      },
      result: "Bu ezgi iki yüz yıldır seviliyor.",
      skill: "Neşeye Övgü",
      title: "Neşeye Övgü",
    },
    "on-the-beat": {
      bridge: {
        text: "Dörde kadar say ve gir. Birini kaçırırsan sıradakini yakala.",
        title: "Şimdi müzik yürüyor",
      },
      canDo: "Dengeli bir ritme ayak uydurmak",
      newThing: { text: "Her nota bir vuruşa denk gelir, adım gibi.", title: "Bir, iki, üç, dört" },
      result: "Dengeli bir ritim ayaklara tempo tutturur.",
      skill: "Ritmi korumak",
      title: "Ritmi koru",
    },
    saints: {
      bridge: { text: "Önce yavaşça öğren, sonra ritmi koru.", title: "Yürüyüş şarkısı" },
      canDo: "When the Saints Go Marching In şarkısını çalmak",
      newThing: { text: "Aynı birkaç nota her dizeyi başlatır.", title: "İlk yarıyı dinle" },
      result: "Sokak bandoları yüz yıldır bu şarkıyla yürüyor.",
      skill: "When the Saints Go Marching In",
      title: "When the Saints Go Marching In",
    },
    "second-chord": {
      bridge: {
        text: "Sakin bir geçiş hızlı olandan daha değerli.",
        title: "Önce bir akor, sonra öbürü",
      },
      canDo: "İki akor arasında geçiş yapmak",
      newThing: {
        text: "Kımıldamadan önce her parmağın nereye gittiğine bak.",
        title: "Yeni bir şekil",
      },
      result: "Bugünün yavaş geçişleri yarın hızlanır.",
      skill: "Akor değiştirmek",
      title: "İkinci bir akor",
    },
    "second-note": {
      bridge: { text: "Aralarında acele etme. Vaktin var.", title: "Önce biri, sonra öbürü" },
      canDo: "İki nota arasında gidip gelmek",
      newThing: {
        text: "Neyin değiştiğine, neyin yerinde kaldığına bak.",
        title: "İkinci bir nota",
      },
      result: "Her ezgi böyle geçişlerden oluşur.",
      skill: "İki nota",
      title: "İki nota",
    },
    "sixth-note": {
      bridge: {
        text: "Son bölüm Daha Dün Annemizin şarkısının başı.",
        title: "Yeni bir ezgi açıyor",
      },
      canDo: "Altıncı notaya uzanıp geri dönmek",
      newThing: { text: "Bildiğin beşinin hemen ardından gelir.", title: "Bir adım daha" },
      result: "En bilinen ezgilerden bazıları altı notaya sığar.",
      skill: "Altıncı nota",
      title: "Altıncı bir nota",
    },
    steady: {
      bridge: { text: "Her notaya aynı süreyi ve aynı gücü ver.", title: "Bugün yavaş gitmek iyi" },
      canDo: "Notadan notaya aynı sesi korumak",
      newThing: {
        text: "Her notanın sürmesine izin ver. Sıradaki, o bitince başlar.",
        title: "Uzun ve eşit",
      },
      result: "Eşit notalar her hızda güzel duyulur.",
      skill: "Dengeli ses",
      title: "Dengeli bir ses",
    },
    strum: {
      bridge: {
        text: "Dörde kadar say ve gir. Birini kaçırırsan sıradakini yakala.",
        title: "Şimdi müzik yürüyor",
      },
      canDo: "Her vuruşta tellere bir kez vurmak",
      newThing: {
        text: "Tellere her dokunuş bir vuruşa denk gelir, adım gibi.",
        title: "Bir, iki, üç, dört",
      },
      result: "Dengeli bir ritim ayaklara tempo tutturur.",
      skill: "Vuruşta tel çalmak",
      title: "Ritmi koru",
    },
    "strum-twice": {
      bridge: { text: "Elin hep sallansın, aralarda bile.", title: "Gevşek bilek" },
      canDo: "Tellere ritimde aşağı ve yukarı vurmak",
      newThing: { text: "Vuruşta aşağı, arada yukarı.", title: "Vuruş başına iki" },
      result: "Bu salınım pek çok şarkının sesidir.",
      skill: "Aşağı ve yukarı çalmak",
      title: "Aşağı ve yukarı",
    },
    "third-chord": {
      bridge: { text: "Bütün parmaklarını birlikte oynatmayı dene.", title: "Gidiş geliş" },
      canDo: "Üçüncü bir akora geçip geri dönmek",
      newThing: {
        text: "Parmaklarını tek tek yerleştir, sonra hepsini birden çal.",
        title: "Bir şekil daha",
      },
      result: "Üç akor binlerce şarkıya yeter.",
      skill: "Üçüncü akor",
      title: "Üçüncü bir akor",
    },
    "third-note": {
      bridge: {
        text: "Son bölüm, belki de bildiğin bir şarkının başı.",
        title: "Şimdi ezgi oluyorlar",
      },
      canDo: "Üç nota ve bir ezginin başını çalmak",
      newThing: {
        text: "Önce onu tek başına bul. Sonra öbür ikisine katılır.",
        title: "Üçüncü bir nota",
      },
      result: "Bu üç nota gerçek bir ezginin başı.",
      skill: "Üç nota",
      title: "Üç nota, bir ezgi",
    },
    twinkle: {
      bridge: { text: "Sonra baştan sona bütün ezgi.", title: "Önce ortası" },
      canDo: "Daha Dün Annemizin şarkısını çalmak",
      newThing: { text: "Aynı şekilde başlar ve biter.", title: "Bir kez dinle" },
      result: "Başladığı gibi biter, yani öğrenecek daha az şey var.",
      skill: "Daha Dün Annemizin",
      title: "Daha Dün Annemizin",
    },
    "twinkle-in-time": {
      bridge: { text: "İkinci sefer biraz daha hızlı gider.", title: "Yavaş, sonra daha hızlı" },
      canDo: "Aynı ezgiyi yavaş, sonra daha hızlı çalmak",
      newThing: { text: "Bildiğin ezgi bu. Şimdi ritimle yürüyor.", title: "Önce yavaş" },
      result: "Hız, yavaşlıkta başlar.",
      skill: "Hızlanmak",
      title: "Aynı ezgi, biraz daha hızlı",
    },
    "two-per-beat": {
      bridge: { text: "İlerlerken “bir ve iki ve” demeyi dene.", title: "İçinden say" },
      canDo: "Bir vuruşa iki nota sığdırmak",
      newThing: { text: "Vuruş aynı kalır. İki nota onu paylaşır.", title: "İki kat hızlı" },
      result: "Bu, ilk ezgindi, iki kat hızlı.",
      skill: "Vuruş başına iki nota",
      title: "Vuruş başına iki nota",
    },
    "wide-leaps": {
      bridge: { text: "Son bölüm Amazing Grace’in başı.", title: "Tırmanma zamanı" },
      canDo: "En kalın notandan ince bir notaya gidip dönmek",
      newThing: { text: "Ezgi büyük adımlarla çıkar, sonra geri iner.", title: "Uzun bir çıkış" },
      result: "Bir ezgiye duygusunu büyük çıkışlar verir.",
      skill: "Geniş sıçrayışlar",
      title: "Kalından inceye",
    },
  },
  tunes: {
    "amazing-grace": "Amazing Grace",
    "au-clair-de-la-lune": "Au clair de la lune",
    "happy-birthday": "İyi ki Doğdun",
    "jingle-bells": "Jingle Bells",
    "mary-had-a-little-lamb": "Mary’nin Bir Kuzusu Var",
    "ode-to-joy": "Neşeye Övgü",
    twinkle: "Daha Dün Annemizin",
    "when-the-saints": "When the Saints Go Marching In",
  },
};
