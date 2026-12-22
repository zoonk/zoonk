/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const ja: LanguageWords = {
  chapters: {
    firstChords: { description: "いくつもの音を同時に鳴らす", title: "コード入門" },
    firstSounds: { description: "楽な姿勢で、最初の音を出す", title: "はじめての音" },
    firstTune: { description: "長い音と短い音、そしてベートーヴェンの曲", title: "はじめての曲" },
    inTime: { description: "ゆっくりから速くまで、拍を保つ", title: "リズムに乗る" },
    more: { description: "大きな曲に必要な最後の音", title: "音を増やす" },
    twoThings: { description: "弾ける曲が増える新しい動き", title: "もう一歩先へ" },
    wholePiece: { description: "最初の音から最後まで、聴いてもらえる曲に", title: "一曲まるごと" },
  },
  course: "はじめての音から1曲まるごとまで、1回数分ずつ",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "うまくいかない音があっても、そのまま続けます。ほとんどの人は気づきません。",
            title: "ひと息つきましょう",
          },
        },
        "first-sound": {
          body: {
            picture: "弓の端に丸くそえた手",
            text: "弓は、小さな鳥を持つように。肩の力を抜きましょう。",
            title: "軽く持ちます",
          },
          newThing: {
            text: "いちばん太い線が、いちばん太い弦です。丸い輪の弦は、指で押さえません。",
            title: "一つの音",
          },
        },
        "fourth-note": {
          body: {
            text: "少しずれて聞こえたら、指をほんの少し動かしましょう。",
            title: "耳を信じて",
          },
        },
        leaps: {
          body: {
            text: "弦を替えるときは、腕全体が少し傾きます。弓はまっすぐのままです。",
            title: "腕を傾けます",
          },
        },
        "long-and-short": {
          body: {
            text: "長い音ではゆっくり動かして、最後まで弓を残します。",
            title: "弓を節約します",
          },
        },
        "second-note": {
          body: {
            text: "弓をゆっくり、水平に動かします。弓の重さが音になります。",
            title: "まっすぐな線",
          },
          newThing: { text: "数字は、人差し指から数えた指の番号です。", title: "二つ目の音" },
        },
        "third-note": {
          body: { text: "小さなハンマーのように落として、力を抜きます。", title: "指を落とします" },
        },
        "two-per-beat": {
          body: { text: "速い音には、真ん中あたりを短く使えば足ります。", title: "弓は短く" },
        },
      },
      prompt: "表示どおりに演奏しましょう。",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "うまくいかない音があっても、そのまま続けます。ほとんどの人は気づきません。",
            title: "ひと息つきましょう",
          },
        },
        "fifth-note": {
          body: {
            text: "最初は唇が疲れて当然です。必要なときは少し休みましょう。",
            title: "唇を休めます",
          },
        },
        "first-sound": {
          body: {
            picture: "マウスピースに息を吹き込む人の横顔",
            text: "唇を閉じて、震えるまで息を吹きます。次に、マウスピースで同じことをします。",
            title: "まず唇を震わせます",
          },
        },
        leaps: {
          body: {
            text: "上がるときは息を速くします。唇に強く押しつけても高くはなりません。",
            title: "速い息で高い音",
          },
        },
        "long-and-short": {
          body: { text: "音の終わりまで、ずっと息を吹き込みましょう。", title: "息を流し続けます" },
        },
        "second-note": {
          body: {
            text: "肩は動かさず、おなかをふくらませます。たっぷりの息が豊かな音になります。",
            title: "おなかで息を吸います",
          },
        },
        "third-note": {
          body: {
            text: "手の形が同じでも、いくつかの音が出ます。唇を速く震わせると高い音になります。",
            title: "音を選ぶのは唇です",
          },
        },
        "two-per-beat": {
          body: {
            text: "息を流したまま、舌で一つひとつの音を始めます。",
            title: "「タタ」と言うように",
          },
        },
      },
      prompt: "表示どおりに演奏しましょう。",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "うまくいかない音があっても、そのまま続けます。ほとんどの人は気づきません。",
            title: "ひと息つきましょう",
          },
        },
        "first-chord": {
          body: {
            text: "指先を立てて置きます。最初は指先がひりひりしますが、痛むときは休みましょう。",
            title: "指を丸めます",
          },
          newThing: {
            text: "いちばん太い線がいちばん太い弦で、丸い輪の弦は指で押さえません。数字は、人差し指から数えた指の番号です。",
            title: "いくつもの音を一度に",
          },
        },
        "first-notes": {
          body: {
            picture:
              "楽器を片方の脚にのせて座り、片手はネックに、もう片方の手は弦の上に置いている人",
            text: "背すじを伸ばして、楽器を体に軽く寄せます。肩の力を抜きましょう。",
            title: "足の上に乗せます",
          },
          newThing: {
            text: "いちばん太い線がいちばん太い弦で、丸い輪の弦は指で押さえません。数字は、人差し指から数えた指の番号です。",
            title: "三つの音",
          },
        },
        "fourth-note": {
          body: {
            text: "ネックの後ろで力を抜いておきます。力むと手はすぐ疲れます。",
            title: "親指は楽に",
          },
        },
        leaps: {
          body: {
            text: "はじく手は近くに置いたまま。小さな動きで十分です。",
            title: "やさしくはじきます",
          },
        },
        steady: {
          body: {
            text: "指の先にある金属の棒の近くを押さえます。そこなら軽い力で足ります。",
            title: "指先で押さえます",
          },
        },
        strum: {
          body: {
            text: "力を抜きましょう。腕の重さがほとんどの仕事をしてくれます。",
            title: "腕を落とすように",
          },
        },
      },
      prompt: "表示どおりに演奏しましょう。",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "うまくいかない音があっても、そのまま続けます。ほとんどの人は気づきません。",
            title: "ひと息つきましょう",
          },
        },
        "first-chord": {
          body: { text: "一つの鍵盤のつもりで、同時に押しましょう。", title: "全部いっぺんに" },
        },
        "first-notes": {
          body: {
            picture: "指を丸くして鍵盤にのせた手",
            text: "背すじを伸ばして、小さなボールを持つつもりで。手首は柔らかくします。",
            title: "指を丸めます",
          },
          newThing: { text: "数字は、親指から数えた指の番号です。", title: "三つの音" },
        },
        "four-chords": {
          newThing: {
            text: "これで、何百もの曲のコードがそろいます。",
            title: "四つ目がそろいます",
          },
        },
        leaps: {
          body: { text: "飛ぶときも、指は鍵盤の近くに置いておきます。", title: "近くにいましょう" },
        },
        "sixth-note": { newThing: { text: "手を少し開いて届かせます。", title: "もう一歩先へ" } },
        steady: {
          body: {
            text: "次の音まで鍵盤を押さえておきます。離すと音は止まります。",
            title: "押したままにします",
          },
        },
        strum: {
          canDo: "拍ごとにコードを弾く",
          newThing: {
            text: "足音のように、拍に合わせてコードを弾きます。",
            title: "いち、に、さん、し",
          },
          skill: "拍に合わせたコード",
          title: "拍を保つ",
        },
        "strum-twice": {
          bridge: { text: "鍵盤の近くで、軽くはずませましょう。", title: "手首は柔らかく" },
          canDo: "一拍にコードを二回弾く",
          newThing: { text: "拍は同じです。コードが二回鳴ります。", title: "一拍に二回" },
          result: "軽いはずみが、曲を前に進めます。",
          skill: "速いコード",
          title: "一拍に二回のコード",
        },
      },
      prompt: "表示どおりに演奏しましょう。",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "「アメイジング・グレイス」を歌う" },
        concert: {
          body: {
            text: "うまくいかない音があっても、そのまま続けます。ほとんどの人は気づきません。",
            title: "ひと息つきましょう",
          },
          canDo: "いくつもの曲を続けて歌う",
        },
        "fifth-note": {
          body: {
            text: "あごの力を抜きます。苦しくなったら、小さな声で歌いましょう。",
            title: "高い音も力まずに",
          },
        },
        "first-notes": {
          body: {
            picture: "まっすぐ立ち、片手を下腹に当てて歌う人",
            text: "肩は動かさず、おなかをふくらませます。力む必要はありません。",
            title: "まっすぐ立って、深く息を",
          },
          bridge: {
            text: "出しやすい音をハミングすると、そこから始まります。",
            title: "楽なところから始めましょう",
          },
          canDo: "三つの音と曲の出だしを歌う",
          newThing: {
            text: "少しずつ低くなります。まず聴いてから、歌って返しましょう。",
            title: "三つの音",
          },
        },
        "happy-birthday": { canDo: "「ハッピーバースデートゥーユー」を歌う" },
        "jingle-bells": { canDo: "「ジングルベル」のサビを歌う" },
        leaps: {
          body: {
            text: "次の音を想像してから、そこへ向かいましょう。",
            title: "歌う前に思い浮かべます",
          },
        },
        "long-and-short": {
          body: {
            text: "曲がひと休みするところで、静かに吸いましょう。",
            title: "フレーズの間で息を吸います",
          },
        },
        "mary-had-a-little-lamb": { canDo: "短い曲を最初から最後まで歌う" },
        "next-notes": { canDo: "「ハッピーバースデートゥーユー」の出だしを歌う" },
        "ode-in-time": { canDo: "一曲を通して拍に合わせて歌う" },
        "ode-to-joy": { canDo: "「歓喜の歌」を歌う" },
        saints: { canDo: "「聖者の行進」を歌う" },
        steady: {
          body: { text: "口を開けて、最後まで息を流しましょう。", title: "「あー」で歌います" },
        },
        twinkle: { canDo: "「きらきら星」を歌う" },
        "twinkle-in-time": { canDo: "同じ曲をゆっくり、それから速く歌う" },
        "two-per-beat": {
          body: { text: "速い音も、はっきり楽に歌えます。", title: "「ラララ」で歌います" },
        },
      },
      prompt: "表示どおりに歌いましょう。",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "うまくいかない音があっても、そのまま続けます。ほとんどの人は気づきません。",
            title: "ひと息つきましょう",
          },
        },
        "fifth-note": {
          body: {
            text: "最初は唇が疲れて当然です。必要なときは少し休みましょう。",
            title: "唇を休めます",
          },
        },
        "first-sound": {
          body: {
            picture: "楽器を口に当て、両手で持って吹いている人",
            text: "おなかで息を吸って、やさしく吹きます。大きさより、やわらかさと均等さです。",
            title: "細く安定した息",
          },
        },
        leaps: {
          body: {
            text: "たくさんの指が動く跳躍もあります。全部同時に動かしましょう。",
            title: "指をそろえて",
          },
        },
        "long-and-short": {
          body: { text: "音の終わりまで、ずっと息を吹き込みましょう。", title: "息を流し続けます" },
        },
        "second-note": {
          body: {
            text: "指の柔らかいところを使います。わずかなすき間でも音が変わります。",
            title: "すき間をなくします",
          },
        },
        "third-note": {
          body: {
            text: "押さえる場所のすぐ上に浮かせておきます。大きく動くと遅れます。",
            title: "指は近くに",
          },
        },
        "two-per-beat": {
          body: {
            text: "息を流したまま、舌で一つひとつの音を始めます。",
            title: "「タタ」と言うように",
          },
        },
      },
      prompt: "表示どおりに演奏しましょう。",
    },
  },
  instruments: {
    accordion: { aliases: ["ピアノアコーディオン"], name: "アコーディオン" },
    altoSax: {
      aliases: ["サックス", "サクソフォン", "アルトサクソフォン"],
      name: "アルトサックス",
    },
    bassGuitar: { aliases: ["ベースギター", "エレキベース"], name: "ベース" },
    bassoon: { aliases: ["バスーン"], name: "ファゴット" },
    cello: { aliases: [], name: "チェロ" },
    clarinet: { aliases: [], name: "クラリネット" },
    doubleBass: { aliases: ["ウッドベース", "ダブルベース"], name: "コントラバス" },
    flute: { aliases: [], name: "フルート" },
    frenchHorn: { aliases: ["フレンチホルン"], name: "ホルン" },
    guitar: {
      aliases: ["アコギ", "アコースティックギター", "エレキギター", "クラシックギター"],
      name: "ギター",
    },
    mandolin: { aliases: [], name: "マンドリン" },
    oboe: { aliases: [], name: "オーボエ" },
    piano: { aliases: ["キーボード", "電子ピアノ", "エレクトリックピアノ"], name: "ピアノ" },
    piccolo: { aliases: [], name: "ピッコロ" },
    sopranoSax: { aliases: ["ソプラノサクソフォン"], name: "ソプラノサックス" },
    tenorSax: { aliases: ["テナーサクソフォン"], name: "テナーサックス" },
    trombone: { aliases: [], name: "トロンボーン" },
    trumpet: { aliases: ["ラッパ"], name: "トランペット" },
    tuba: { aliases: ["テューバ"], name: "チューバ" },
    ukulele: { aliases: [], name: "ウクレレ" },
    viola: { aliases: ["ビオラ"], name: "ヴィオラ" },
    violin: { aliases: ["ヴァイオリン"], name: "バイオリン" },
    voice: { aliases: ["歌う", "ボーカル", "声楽", "ボイストレーニング", "歌唱"], name: "歌" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "急がないほうが美しく響く曲です。", title: "ゆっくり、やさしく" },
      canDo: "「アメイジング・グレイス」を演奏する",
      newThing: {
        text: "いち、に、さん、と三つずつ揺れる曲です。",
        title: "前半を聴いてみましょう",
      },
      result: "音はゆっくりした曲で育ちます。",
      skill: "アメイジング・グレイス",
      title: "アメイジング・グレイス",
    },
    "bass-line": {
      bridge: { text: "みんなが、その安定した音についてきます。", title: "全体を支える役です" },
      canDo: "曲の低いパートを演奏する",
      newThing: { text: "この音が、曲を下から支えます。", title: "低いパート" },
      result: "バンドを一つにしているのは、このパートです。",
      skill: "ベースライン",
      title: "ベースライン",
    },
    "change-in-time": {
      bridge: { text: "指を動かしながら、数え続けます。", title: "空いた拍を使いましょう" },
      canDo: "拍を崩さずにコードを替える",
      newThing: { text: "空いた拍は、コードを替えるためにあります。", title: "動くための一拍" },
      result: "完璧なコードより、拍を保つことが大切です。",
      skill: "拍に合わせたコードチェンジ",
      title: "拍に合わせて替える",
    },
    "chord-song": {
      bridge: {
        text: "コードを弾きながら、頭の中でメロディーを聴きましょう。",
        title: "メロディー、そしてコード",
      },
      canDo: "曲のコードを弾く",
      newThing: { text: "知っているメロディーを、二つのコードが支えます。", title: "曲のもう半分" },
      result: "このコードに合わせて、誰かが歌えます。",
      skill: "曲のコード",
      title: "曲につけるコード",
    },
    concert: {
      bridge: { text: "よかったら、誰かに聴いてもらいましょう。", title: "四曲続けて" },
      canDo: "いくつもの曲を続けて演奏する",
      result: "四曲続ければ、もうコンサートです。",
      skill: "小さなコンサート",
      title: "はじめてのコンサート",
    },
    "fifth-note": {
      bridge: { text: "上がって、折り返して、戻ります。", title: "五つの音を続けて" },
      canDo: "五つの音を上がって下りる",
      newThing: { text: "有名な曲に必要な最後の音です。", title: "五つ目の音" },
      result: "五つの音だけで、何百もの曲ができます。",
      skill: "五つの音",
      title: "五つの音",
    },
    "first-chord": {
      bridge: {
        text: "指が場所を見つけるまで、音楽は待っています。",
        title: "好きなだけ時間をかけて",
      },
      canDo: "はじめてのコードを弾く",
      newThing: {
        text: "一緒に鳴らすとコードになります。指は一本ずつ置きましょう。",
        title: "いくつもの音を一度に",
      },
      result: "指は日ごとに、コードを速く見つけます。",
      skill: "はじめてのコード",
      title: "はじめてのコード",
    },
    "first-notes": {
      bridge: {
        text: "ゆっくりで大丈夫です。Zoonkは待っています。",
        title: "画面を見える場所に置いてください",
      },
      canDo: "三つの音と曲の出だしを演奏する",
      newThing: {
        text: "それぞれに場所があります。まず聴いてから、探してみましょう。",
        title: "三つの音",
      },
      result: "この三つの音は、本物の曲の出だしです。",
      skill: "最初の音",
      title: "最初の音",
    },
    "first-sound": {
      bridge: {
        text: "ゆっくりで大丈夫です。Zoonkは待っています。",
        title: "画面を見える場所に置いてください",
      },
      canDo: "長く安定した音を一つ出す",
      newThing: { text: "一度聴いてみましょう。それが目指す音です。", title: "一つの音" },
      result: "誰でも、長い一音から始まります。",
      skill: "はじめての一音",
      title: "はじめての一音",
    },
    "four-chords": {
      bridge: { text: "最後のコードの次は、また最初のコードです。", title: "ぐるぐる回る" },
      canDo: "四つのコードを一周して、また始める",
      newThing: { text: "何百もの曲が、この四つのコードを回っています。", title: "有名な四つ" },
      result: "この四つのコードが、あちこちで聞こえてきます。",
      skill: "四つのコードを回す",
      title: "四つのコードで何百曲",
    },
    "fourth-chord": {
      bridge: { text: "好きなだけゆっくり進みましょう。", title: "三つのコードを続けて" },
      canDo: "三つのコードを続けて弾く",
      newThing: { text: "ゆっくりで大丈夫です。指を一本ずつ置きましょう。", title: "もう一つの形" },
      result: "戻ってくるたびに、形が早く決まります。",
      skill: "四つ目のコード",
      title: "四つ目のコード",
    },
    "fourth-note": {
      bridge: {
        text: "新しい音は、まず一つだけ。それから知っている音と並べます。",
        title: "上がって、戻る",
      },
      canDo: "四つの音を上がって下りる",
      newThing: { text: "知っている三つの音のすぐ次にあります。", title: "四つ目の音" },
      result: "多くの曲は、こうして一歩ずつ進みます。",
      skill: "四つ目の音",
      title: "もう一つの音",
    },
    "happy-birthday": {
      bridge: { text: "少しずつ覚えて、それから拍を保ちます。", title: "次のお祝いのために" },
      canDo: "「ハッピーバースデートゥーユー」を演奏する",
      newThing: {
        text: "誰もがそらで歌える曲です。大きな跳躍は後半に来ます。",
        title: "前半を聴いてみましょう",
      },
      result: "誰かの誕生日は、いつもすぐそこです。",
      skill: "ハッピーバースデー",
      title: "ハッピーバースデー",
    },
    "hold-and-rest": {
      bridge: { text: "静かな拍も、ほかの拍と同じ長さです。", title: "すき間を数えましょう" },
      canDo: "長い音を伸ばし、休みで静かにする",
      newThing: { text: "休みは、音のない拍です。数え続けましょう。", title: "静けさも一拍" },
      result: "静けさも音楽の一部です。",
      skill: "伸ばす音と休み",
      title: "伸ばして、休む",
    },
    "jingle-bells": {
      bridge: { text: "前半が、新しい終わり方で戻ってきます。", title: "前半、そして全部" },
      canDo: "「ジングルベル」のサビを演奏する",
      newThing: {
        text: "すぐにわかる曲です。使う音は五つだけです。",
        title: "前半を聴いてみましょう",
      },
      result: "同じ音が何度も戻ってきます。だから耳に残ります。",
      skill: "ジングルベル",
      title: "ジングルベル",
    },
    jump: {
      bridge: {
        text: "今日は新しく探す音はありません。変わるのは順番だけです。",
        title: "同じ音、違う順番",
      },
      canDo: "音を一つ飛ばして、次の音に着地する",
      newThing: {
        text: "最初の音から最後の音へ。動く前に先を見ましょう。",
        title: "真ん中を飛び越えて",
      },
      result: "曲の中では、いつもこんなふうに音が飛びます。",
      skill: "音を飛ばす",
      title: "音を一つ飛ばす",
    },
    leaps: {
      bridge: { text: "今の音ではなく、次の音を見ます。", title: "先を見ましょう" },
      canDo: "低い音から高い音へ飛ぶ",
      newThing: {
        text: "隣どうしの音ではありません。離れる前に、次の音を見ましょう。",
        title: "音を飛ばしながら",
      },
      result: "先を見ると、跳躍は小さく感じます。",
      skill: "大きな跳躍",
      title: "大きな跳躍",
    },
    "left-hand": {
      bridge: { text: "ぎこちなく感じても、それが普通です。", title: "右手はお休みです" },
      canDo: "左手で曲を弾く",
      newThing: { text: "同じ曲を、今度は左手で。中指から始めます。", title: "もう片方の手" },
      result: "手はそれぞれのペースで覚えます。",
      skill: "左手",
      title: "左手で弾く",
    },
    "long-and-short": {
      bridge: { text: "短い音はすぐ次へ。長い音は急ぎません。", title: "長い音はたっぷりと" },
      canDo: "長い音と短い音の長さを守る",
      newThing: {
        text: "フランスの古い歌です。二倍の長さの音があります。",
        title: "一度聴いてみましょう",
      },
      result: "長い音があると、曲が息をします。",
      skill: "長い音と短い音",
      title: "長い音と短い音",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "終わりのところを、先にそこだけ練習します。", title: "最初から最後まで" },
      canDo: "短い曲を最初から最後まで演奏する",
      newThing: {
        text: "歌ったことがあるかもしれません。音はもう全部知っています。",
        title: "一度聴いてみましょう",
      },
      result: "最初の音から最後の音まで、まるごと一曲です。",
      skill: "はじめての曲",
      title: "はじめての曲",
    },
    "more-notes": {
      bridge: {
        text: "まずその音だけ。それから知っている音の中に入れます。",
        title: "新しい音と知っている音",
      },
      canDo: "知っている音に新しい音を加える",
      newThing: { text: "もう知っている音の隣にあります。", title: "新しい音" },
      result: "新しい音が増えるたびに、曲が増えます。",
      skill: "新しい音",
      title: "新しい音",
    },
    "next-notes": {
      bridge: {
        text: "最後は「ハッピーバースデートゥーユー」の出だしです。",
        title: "みんなが知っている歌",
      },
      canDo: "「ハッピーバースデートゥーユー」の出だしを演奏する",
      newThing: { text: "これで、この先の曲に必要な音がそろいます。", title: "あと少しです" },
      result: "この先の曲に必要な音は、これで全部です。",
      skill: "ハッピーバースデーの出だし",
      title: "ハッピーバースデーの出だし",
    },
    "ode-in-time": {
      bridge: {
        text: "音を逃しても、次の音から入れば大丈夫です。",
        title: "止まらずに進みましょう",
      },
      canDo: "一曲を通して拍に合わせる",
      newThing: { text: "最初の音は少し長めです。次の音はさっと。", title: "長い音と短い音" },
      result: "止まらずに進むから、音楽になります。",
      skill: "拍に合わせた一曲",
      title: "歓喜の歌を拍に合わせて",
    },
    "ode-to-joy": {
      bridge: {
        text: "前半と後半はほとんど同じです。違うのは終わり方だけです。",
        title: "前半、後半、そして全部",
      },
      canDo: "「歓喜の歌」を演奏する",
      newThing: {
        text: "ベートーヴェンの曲ですが、使うのは知っている五つの音だけです。",
        title: "前半を聴いてみましょう",
      },
      result: "二百年もの間、愛されてきた曲です。",
      skill: "歓喜の歌",
      title: "歓喜の歌",
    },
    "on-the-beat": {
      bridge: {
        text: "四つ数えたら始まりです。逃しても、次の拍で入りましょう。",
        title: "ここから音楽が動きます",
      },
      canDo: "安定した拍についていく",
      newThing: { text: "足音のように、どの音も拍に合わせます。", title: "いち、に、さん、し" },
      result: "安定した拍には、つい足が動きます。",
      skill: "拍を保つ",
      title: "拍を保つ",
    },
    saints: {
      bridge: { text: "まずゆっくり覚えて、それから拍を保ちます。", title: "行進のための歌" },
      canDo: "「聖者の行進」を演奏する",
      newThing: {
        text: "どの行も、同じいくつかの音で始まります。",
        title: "前半を聴いてみましょう",
      },
      result: "街の楽隊が、百年もこの曲で行進してきました。",
      skill: "聖者の行進",
      title: "聖者の行進",
    },
    "second-chord": {
      bridge: {
        text: "速さより、落ち着いて替えることが大切です。",
        title: "一つのコードから、もう一つへ",
      },
      canDo: "二つのコードを行き来する",
      newThing: { text: "動く前に、それぞれの指の行き先を見ましょう。", title: "新しい形" },
      result: "今日のゆっくりが、明日の速さになります。",
      skill: "コードチェンジ",
      title: "二つ目のコード",
    },
    "second-note": {
      bridge: {
        text: "音の間はゆっくりで大丈夫です。急がなくてかまいません。",
        title: "一つ、そしてもう一つ",
      },
      canDo: "二つの音を行き来する",
      newThing: { text: "何が変わって、何が変わらないかを見ましょう。", title: "二つ目の音" },
      result: "どんな曲も、こうした動きでできています。",
      skill: "二つの音",
      title: "二つの音",
    },
    "sixth-note": {
      bridge: { text: "最後は「きらきら星」の出だしです。", title: "新しい曲が開きます" },
      canDo: "六つ目の音まで行って戻る",
      newThing: { text: "知っている五つの音のすぐ次にあります。", title: "もう一歩先へ" },
      result: "六つの音の中に、誰もが知る曲がいくつもあります。",
      skill: "六つ目の音",
      title: "六つ目の音",
    },
    steady: {
      bridge: { text: "どの音にも、同じ長さと同じ強さを。", title: "今日はゆっくりがいい日です" },
      canDo: "音が変わっても同じ響きを保つ",
      newThing: {
        text: "一つひとつの音を十分に伸ばします。終わったら次の音です。",
        title: "長く、均等に",
      },
      result: "そろった音は、どんな速さでもきれいに響きます。",
      skill: "安定した音",
      title: "安定した音",
    },
    strum: {
      bridge: {
        text: "四つ数えたら始まりです。逃しても、次の拍で入りましょう。",
        title: "ここから音楽が動きます",
      },
      canDo: "拍ごとに一回ストロークする",
      newThing: {
        text: "足音のように、拍に合わせてストロークします。",
        title: "いち、に、さん、し",
      },
      result: "安定した拍には、つい足が動きます。",
      skill: "拍に合わせたストローク",
      title: "拍を保つ",
    },
    "strum-twice": {
      bridge: { text: "弾かない間も、手を揺らし続けましょう。", title: "手首は柔らかく" },
      canDo: "拍に合わせてダウンとアップで弾く",
      newThing: { text: "拍でダウン、間でアップです。", title: "一拍に二回" },
      result: "この揺れが、多くの曲の響きになります。",
      skill: "ダウンとアップのストローク",
      title: "ダウンとアップ",
    },
    "third-chord": {
      bridge: { text: "全部の指を同時に動かしてみましょう。", title: "行ったり来たり" },
      canDo: "三つ目のコードに替えて戻る",
      newThing: { text: "指を一本ずつ置いてから、全部一緒に鳴らします。", title: "もう一つの形" },
      result: "コードが三つあれば、何千もの曲になります。",
      skill: "三つ目のコード",
      title: "三つ目のコード",
    },
    "third-note": {
      bridge: {
        text: "最後は、聞いたことがあるかもしれない歌の出だしです。",
        title: "いよいよ曲になります",
      },
      canDo: "三つの音と曲の出だしを演奏する",
      newThing: {
        text: "まずその音だけを探します。それから前の二つと合わせます。",
        title: "三つ目の音",
      },
      result: "この三つの音は、本物の曲の出だしです。",
      skill: "三つの音",
      title: "三つの音で曲になる",
    },
    twinkle: {
      bridge: { text: "それから、最初から最後まで通します。", title: "まず真ん中から" },
      canDo: "「きらきら星」を演奏する",
      newThing: { text: "始まりと終わりが同じ曲です。", title: "一度聴いてみましょう" },
      result: "終わりは始まりと同じなので、覚えることが減ります。",
      skill: "きらきら星",
      title: "きらきら星",
    },
    "twinkle-in-time": {
      bridge: { text: "二回目は少しだけ速くなります。", title: "ゆっくり、それから速く" },
      canDo: "同じ曲をゆっくり、それから速く演奏する",
      newThing: { text: "知っている曲です。今度は拍に合わせて進みます。", title: "まずはゆっくり" },
      result: "速さは、ゆっくりから始まります。",
      skill: "速くしていく",
      title: "きらきら星をもう少し速く",
    },
    "two-per-beat": {
      bridge: { text: "「いち、と、に、と」と数えながら進みます。", title: "頭の中で数えましょう" },
      canDo: "一拍に二つの音を入れる",
      newThing: { text: "拍は同じです。そこに二つの音が入ります。", title: "二倍の速さで" },
      result: "はじめての曲が、二倍の速さになりました。",
      skill: "一拍に二つの音",
      title: "一拍に二つの音",
    },
    "wide-leaps": {
      bridge: {
        text: "最後は「アメイジング・グレイス」の出だしです。",
        title: "上る準備をしましょう",
      },
      canDo: "一番低い音から高い音へ行って戻る",
      newThing: { text: "大きな歩幅で上がり、また下りてきます。", title: "長い上り坂" },
      result: "大きく上がるところに、曲の気持ちが出ます。",
      skill: "広い跳躍",
      title: "低い音から高い音へ",
    },
  },
  tunes: {
    "amazing-grace": "アメイジング・グレイス",
    "au-clair-de-la-lune": "月の光に",
    "happy-birthday": "ハッピーバースデートゥーユー",
    "jingle-bells": "ジングルベル",
    "mary-had-a-little-lamb": "メリーさんのひつじ",
    "ode-to-joy": "歓喜の歌",
    twinkle: "きらきら星",
    "when-the-saints": "聖者の行進",
  },
};
