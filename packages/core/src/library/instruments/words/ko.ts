/* oxlint-disable max-lines -- Everything a path says in one language stays in one file. */
import { type LanguageWords } from "./language-words";

export const ko: LanguageWords = {
  chapters: {
    firstChords: { description: "여러 음을 한꺼번에 내기", title: "코드 입문" },
    firstSounds: { description: "편하게 자리 잡고 첫 음을 내기", title: "첫 소리" },
    firstTune: { description: "긴 음과 짧은 음, 그리고 베토벤의 선율", title: "첫 곡" },
    inTime: { description: "느리게부터 빠르게까지 박자 지키기", title: "박자 맞추기" },
    more: { description: "큰 곡에 필요한 마지막 소리", title: "더 많은 소리" },
    twoThings: { description: "더 많은 노래를 여는 새 움직임", title: "한 걸음 더" },
    wholePiece: { description: "첫 음부터 끝 음까지, 들려줄 준비", title: "한 곡 전체" },
  },
  course: "첫 음부터 곡 전체까지, 한 번에 몇 분씩",
  families: {
    bowed: {
      lessons: {
        concert: {
          body: {
            text: "놓친 음이 있어도 계속 가세요. 듣는 사람은 대부분 몰라요.",
            title: "숨을 고르세요",
          },
        },
        "first-sound": {
          body: {
            picture: "활 끝을 둥글게 감싸 쥔 손",
            text: "활을 작은 새처럼 쥐세요. 어깨 힘은 빼세요.",
            title: "가볍게 쥐세요",
          },
          newThing: {
            text: "가장 굵은 선이 가장 굵은 줄이에요. 빈 동그라미는 손가락으로 누르지 않는다는 뜻이에요.",
            title: "한 음",
          },
        },
        "fourth-note": {
          body: {
            text: "조금 어긋나게 들리면 손가락을 아주 살짝 옮기세요.",
            title: "귀를 믿으세요",
          },
        },
        leaps: {
          body: {
            text: "줄을 바꿀 때는 팔 전체가 조금 기울어요. 활은 곧게 두세요.",
            title: "팔을 기울이세요",
          },
        },
        "long-and-short": {
          body: { text: "긴 음에서는 천천히 그어서 끝까지 남겨 두세요.", title: "활을 아끼세요" },
        },
        "second-note": {
          body: {
            text: "활을 천천히 수평으로 그으세요. 활의 무게가 소리를 내요.",
            title: "곧은 선 하나",
          },
          newThing: { text: "숫자는 검지부터 센 손가락 번호예요.", title: "두 번째 음" },
        },
        "third-note": {
          body: { text: "작은 망치처럼 내려놓고 힘을 빼세요.", title: "손가락을 떨어뜨리세요" },
        },
        "two-per-beat": {
          body: { text: "빠른 음에는 가운데 근처를 짧게만 쓰면 돼요.", title: "활은 짧게" },
        },
      },
      prompt: "보이는 대로 연주해 보세요.",
    },
    brass: {
      lessons: {
        concert: {
          body: {
            text: "놓친 음이 있어도 계속 가세요. 듣는 사람은 대부분 몰라요.",
            title: "숨을 고르세요",
          },
        },
        "fifth-note": {
          body: {
            text: "처음에는 입술이 지치는 게 당연해요. 필요하면 잠깐 쉬세요.",
            title: "입술을 쉬게 하세요",
          },
        },
        "first-sound": {
          body: {
            picture: "마우스피스에 숨을 불어 넣는 사람의 옆모습",
            text: "입술을 다물고 떨릴 때까지 부세요. 그다음 마우스피스에 대고 똑같이 하세요.",
            title: "먼저 입술을 떨어 보세요",
          },
        },
        leaps: {
          body: {
            text: "올라가려면 숨을 더 빠르게 부세요. 입술을 세게 눌러도 도움이 안 돼요.",
            title: "빠른 숨, 높은 음",
          },
        },
        "long-and-short": {
          body: { text: "음이 끝날 때까지 계속 부세요.", title: "숨이 계속 흐르게" },
        },
        "second-note": {
          body: {
            text: "어깨는 그대로 두고 배를 채우세요. 숨이 넉넉해야 소리가 꽉 차요.",
            title: "배로 숨을 쉬세요",
          },
        },
        "third-note": {
          body: {
            text: "손 모양이 같아도 여러 음이 나요. 입술이 빨리 떨리면 더 높은 음이 나요.",
            title: "음은 입술이 골라요",
          },
        },
        "two-per-beat": {
          body: {
            text: "숨은 계속 흐르고 혀가 음마다 시작을 만들어요.",
            title: "“타타” 하고 말하듯이",
          },
        },
      },
      prompt: "보이는 대로 연주해 보세요.",
    },
    frets: {
      lessons: {
        concert: {
          body: {
            text: "놓친 음이 있어도 계속 가세요. 듣는 사람은 대부분 몰라요.",
            title: "숨을 고르세요",
          },
        },
        "first-chord": {
          body: {
            text: "손끝을 세워서 올리세요. 처음에는 손끝이 얼얼할 수 있지만 아프면 쉬세요.",
            title: "손가락을 둥글게",
          },
          newThing: {
            text: "가장 굵은 선이 가장 굵은 줄이고, 빈 동그라미는 누르지 않는다는 뜻이에요. 숫자는 검지부터 센 손가락 번호예요.",
            title: "여러 음을 한 번에",
          },
        },
        "first-notes": {
          body: {
            picture: "악기를 한쪽 다리에 올리고 앉아 한 손은 넥에, 다른 손은 줄 위에 둔 사람",
            text: "허리를 펴고 악기를 몸에 살짝 기대세요. 어깨 힘은 빼세요.",
            title: "다리 위에 올리세요",
          },
          newThing: {
            text: "가장 굵은 선이 가장 굵은 줄이고, 빈 동그라미는 누르지 않는다는 뜻이에요. 숫자는 검지부터 센 손가락 번호예요.",
            title: "세 음",
          },
        },
        "fourth-note": {
          body: {
            text: "넥 뒤에서 힘을 빼고 두세요. 굳은 손은 금방 지쳐요.",
            title: "엄지는 편하게",
          },
        },
        leaps: {
          body: {
            text: "튕기는 손은 가까이 두세요. 작은 움직임이면 충분해요.",
            title: "살살 튕기세요",
          },
        },
        steady: {
          body: {
            text: "손가락 앞쪽 금속 막대 가까이를 누르세요. 거기서는 힘이 덜 들어요.",
            title: "손가락 끝으로 누르세요",
          },
        },
        strum: {
          body: { text: "힘을 빼세요. 팔 무게가 거의 다 해 줘요.", title: "팔을 툭 떨어뜨리세요" },
        },
      },
      prompt: "보이는 대로 연주해 보세요.",
    },
    keys: {
      lessons: {
        concert: {
          body: {
            text: "놓친 음이 있어도 계속 가세요. 듣는 사람은 대부분 몰라요.",
            title: "숨을 고르세요",
          },
        },
        "first-chord": {
          body: { text: "건반 하나를 누르듯이 동시에 누르세요.", title: "한꺼번에" },
        },
        "first-notes": {
          body: {
            picture: "손가락을 둥글게 구부려 건반에 올린 손",
            text: "허리를 펴고 작은 공을 쥔 듯이 하세요. 손목은 부드럽게 두세요.",
            title: "손가락을 둥글게",
          },
          newThing: { text: "숫자는 엄지부터 센 손가락 번호예요.", title: "세 음" },
        },
        "four-chords": {
          newThing: { text: "이제 수백 곡의 코드를 갖게 돼요.", title: "네 코드의 마지막" },
        },
        leaps: {
          body: { text: "뛸 때도 손가락을 건반 가까이에 두세요.", title: "가까이 머무르세요" },
        },
        "sixth-note": { newThing: { text: "손을 조금 벌려서 닿아 보세요.", title: "한 걸음 더" } },
        steady: {
          body: {
            text: "다음 음까지 건반을 누르고 있으세요. 떼면 소리가 멈춰요.",
            title: "누른 채로 머무르세요",
          },
        },
        strum: {
          canDo: "박마다 코드 치기",
          newThing: { text: "발걸음처럼 박에 맞춰 코드를 쳐요.", title: "하나, 둘, 셋, 넷" },
          skill: "박자에 맞춘 코드",
          title: "박자 지키기",
        },
        "strum-twice": {
          bridge: { text: "건반 가까이에서 살짝 튕기듯 치세요.", title: "손목은 부드럽게" },
          canDo: "한 박에 코드 두 번 치기",
          newThing: { text: "박은 그대로예요. 코드가 두 번 울려요.", title: "한 박에 두 번" },
          result: "가벼운 튕김이 노래를 앞으로 이끌어요.",
          skill: "빠른 코드",
          title: "한 박에 코드 두 번",
        },
      },
      prompt: "보이는 대로 연주해 보세요.",
    },
    voice: {
      lessons: {
        "amazing-grace": { canDo: "‘어메이징 그레이스’ 부르기" },
        concert: {
          body: {
            text: "놓친 음이 있어도 계속 가세요. 듣는 사람은 대부분 몰라요.",
            title: "숨을 고르세요",
          },
          canDo: "여러 곡을 이어서 부르기",
        },
        "fifth-note": {
          body: {
            text: "턱 힘을 빼세요. 조이는 느낌이 들면 더 작게 부르세요.",
            title: "높아도 힘주지 않기",
          },
        },
        "first-notes": {
          body: {
            picture: "곧게 서서 한 손을 아랫배에 대고 노래하는 사람",
            text: "어깨는 그대로 두고 배를 채우세요. 억지로 힘줄 필요가 없어요.",
            title: "곧게 서서 깊게 숨 쉬기",
          },
          bridge: {
            text: "편한 음을 흥얼거리면 거기서 시작해요.",
            title: "편한 곳에서 시작하세요",
          },
          canDo: "세 음과 곡의 첫머리 부르기",
          newThing: { text: "갈수록 조금씩 낮아져요. 먼저 듣고 따라 불러 보세요.", title: "세 음" },
        },
        "happy-birthday": { canDo: "‘생일 축하합니다’ 부르기" },
        "jingle-bells": { canDo: "‘징글벨’ 후렴 부르기" },
        leaps: {
          body: { text: "다음 음을 상상한 다음 그리로 가세요.", title: "부르기 전에 떠올리기" },
        },
        "long-and-short": {
          body: {
            text: "곡이 잠시 쉬는 곳에서 조용히 숨을 들이쉬세요.",
            title: "줄 사이에서 숨 쉬기",
          },
        },
        "mary-had-a-little-lamb": { canDo: "짧은 곡을 처음부터 끝까지 부르기" },
        "next-notes": { canDo: "‘생일 축하합니다’의 첫머리 부르기" },
        "ode-in-time": { canDo: "한 곡 전체를 박자에 맞춰 부르기" },
        "ode-to-joy": { canDo: "‘환희의 송가’ 부르기" },
        saints: { canDo: "‘성자의 행진’ 부르기" },
        steady: {
          body: { text: "입을 벌리고 끝까지 숨을 흘려보내세요.", title: "“아” 하고 부르세요" },
        },
        twinkle: { canDo: "‘작은 별’ 부르기" },
        "twinkle-in-time": { canDo: "같은 곡을 느리게, 그다음 더 빠르게 부르기" },
        "two-per-beat": {
          body: { text: "빠른 음도 또렷하고 쉬워져요.", title: "“랄랄라”로 부르세요" },
        },
      },
      prompt: "보이는 대로 불러 보세요.",
    },
    woodwind: {
      lessons: {
        concert: {
          body: {
            text: "놓친 음이 있어도 계속 가세요. 듣는 사람은 대부분 몰라요.",
            title: "숨을 고르세요",
          },
        },
        "fifth-note": {
          body: {
            text: "처음에는 입술이 지치는 게 당연해요. 필요하면 잠깐 쉬세요.",
            title: "입술을 쉬게 하세요",
          },
        },
        "first-sound": {
          body: {
            picture: "악기를 입술에 대고 두 손으로 잡고 부는 사람",
            text: "배로 숨을 쉬고 부드럽게 부세요. 큰 소리보다 부드럽고 고른 소리가 좋아요.",
            title: "가늘고 고른 숨",
          },
        },
        leaps: {
          body: {
            text: "어떤 도약은 손가락이 많이 움직여요. 모두 같은 순간에 움직이세요.",
            title: "모두 함께",
          },
        },
        "long-and-short": {
          body: { text: "음이 끝날 때까지 계속 부세요.", title: "숨이 계속 흐르게" },
        },
        "second-note": {
          body: {
            text: "손가락의 말랑한 부분을 쓰세요. 아주 작은 틈도 소리를 바꿔요.",
            title: "틈이 없게",
          },
        },
        "third-note": {
          body: {
            text: "제자리 바로 위에 띄워 두세요. 크게 움직이면 늦어져요.",
            title: "손가락은 가까이",
          },
        },
        "two-per-beat": {
          body: {
            text: "숨은 계속 흐르고 혀가 음마다 시작을 만들어요.",
            title: "“타타” 하고 말하듯이",
          },
        },
      },
      prompt: "보이는 대로 연주해 보세요.",
    },
  },
  instruments: {
    accordion: { aliases: ["피아노 아코디언"], name: "아코디언" },
    altoSax: { aliases: ["색소폰", "알토 섹소폰", "섹소폰"], name: "알토 색소폰" },
    bassGuitar: { aliases: ["베이스", "일렉 베이스"], name: "베이스 기타" },
    bassoon: { aliases: ["파곳"], name: "바순" },
    cello: { aliases: [], name: "첼로" },
    clarinet: { aliases: [], name: "클라리넷" },
    doubleBass: { aliases: ["콘트라베이스", "콘트라바스"], name: "더블 베이스" },
    flute: { aliases: ["플룻"], name: "플루트" },
    frenchHorn: { aliases: ["프렌치 호른"], name: "호른" },
    guitar: { aliases: ["통기타", "어쿠스틱 기타", "일렉 기타", "클래식 기타"], name: "기타" },
    mandolin: { aliases: [], name: "만돌린" },
    oboe: { aliases: [], name: "오보에" },
    piano: { aliases: ["키보드", "건반", "전자 피아노", "디지털 피아노"], name: "피아노" },
    piccolo: { aliases: [], name: "피콜로" },
    sopranoSax: { aliases: ["소프라노 섹소폰"], name: "소프라노 색소폰" },
    tenorSax: { aliases: ["테너 섹소폰"], name: "테너 색소폰" },
    trombone: { aliases: [], name: "트롬본" },
    trumpet: { aliases: [], name: "트럼펫" },
    tuba: { aliases: [], name: "튜바" },
    ukulele: { aliases: ["우크렐레"], name: "우쿨렐레" },
    viola: { aliases: [], name: "비올라" },
    violin: { aliases: [], name: "바이올린" },
    voice: { aliases: ["노래하기", "보컬", "성악", "노래 부르기"], name: "노래" },
  },
  lessons: {
    "amazing-grace": {
      bridge: { text: "서두르지 않을 때 가장 아름다운 곡이에요.", title: "느리고 부드럽게" },
      canDo: "‘어메이징 그레이스’ 연주하기",
      newThing: { text: "하나, 둘, 셋, 세 박씩 흔들리는 곡이에요.", title: "앞부분을 들어 보세요" },
      result: "느린 곡에서 소리가 자라요.",
      skill: "어메이징 그레이스",
      title: "어메이징 그레이스",
    },
    "bass-line": {
      bridge: { text: "다른 사람들이 이 고른 음을 따라와요.", title: "모두를 받쳐 주는 자리" },
      canDo: "노래의 낮은 파트 연주하기",
      newThing: { text: "이 음들이 노래를 아래에서 받쳐요.", title: "낮은 파트" },
      result: "밴드를 하나로 묶는 것이 바로 이 파트예요.",
      skill: "베이스 라인",
      title: "베이스 라인",
    },
    "change-in-time": {
      bridge: { text: "손가락이 움직이는 동안 계속 세세요.", title: "빈 박을 쓰세요" },
      canDo: "박자를 놓치지 않고 코드 바꾸기",
      newThing: { text: "비어 있는 박은 코드를 바꾸라고 있어요.", title: "움직일 한 박" },
      result: "완벽한 코드보다 박자를 지키는 것이 중요해요.",
      skill: "박에 맞춘 코드 전환",
      title: "박에 맞춰 바꾸기",
    },
    "chord-song": {
      bridge: { text: "코드를 치면서 머릿속으로 선율을 들어 보세요.", title: "선율, 그다음 코드" },
      canDo: "노래의 코드 치기",
      newThing: { text: "두 코드가 이미 아는 선율을 받쳐 줘요.", title: "노래의 나머지 절반" },
      result: "이 코드에 맞춰 누군가 노래할 수 있어요.",
      skill: "노래의 코드",
      title: "곡에 붙이는 코드",
    },
    concert: {
      bridge: { text: "원한다면 누군가에게 들려주세요.", title: "네 곡을 이어서" },
      canDo: "여러 곡을 이어서 연주하기",
      result: "네 곡을 이으면 연주회가 돼요.",
      skill: "작은 연주회",
      title: "나의 첫 연주회",
    },
    "fifth-note": {
      bridge: { text: "올라갔다가 돌아서 내려오세요.", title: "다섯 음을 이어서" },
      canDo: "다섯 음을 올라갔다 내려오기",
      newThing: { text: "유명한 곡에 필요한 마지막 음이에요.", title: "다섯 번째 음" },
      result: "다섯 음이면 수백 곡을 연주할 수 있어요.",
      skill: "다섯 음",
      title: "다섯 음",
    },
    "first-chord": {
      bridge: { text: "손가락이 자리를 찾는 동안 음악은 기다려요.", title: "필요한 만큼 천천히" },
      canDo: "첫 코드 치기",
      newThing: {
        text: "함께 울리면 코드가 돼요. 손가락을 하나씩 올려 보세요.",
        title: "여러 음을 한 번에",
      },
      result: "손가락은 날마다 더 빨리 코드를 찾아요.",
      skill: "첫 코드",
      title: "나의 첫 코드",
    },
    "first-notes": {
      bridge: { text: "천천히 하세요. Zoonk이 기다릴게요.", title: "화면을 잘 보이는 곳에 두세요" },
      canDo: "세 음과 곡의 첫머리 연주하기",
      newThing: { text: "음마다 자리가 있어요. 먼저 듣고 찾아보세요.", title: "세 음" },
      result: "이 세 음은 진짜 곡의 첫머리예요.",
      skill: "첫 음",
      title: "나의 첫 음",
    },
    "first-sound": {
      bridge: { text: "천천히 하세요. Zoonk이 기다릴게요.", title: "화면을 잘 보이는 곳에 두세요" },
      canDo: "길고 고른 소리 한 번 내기",
      newThing: { text: "한 번 들어 보세요. 바로 그 소리를 찾아가요.", title: "한 음" },
      result: "누구나 긴 소리 하나로 시작해요.",
      skill: "첫 소리",
      title: "나의 첫 소리",
    },
    "four-chords": {
      bridge: { text: "마지막 코드 다음에는 다시 첫 코드예요.", title: "돌고 돌아" },
      canDo: "네 코드를 한 바퀴 돌고 다시 시작하기",
      newThing: { text: "수백 곡이 바로 이 네 코드를 돌아요.", title: "유명한 네 코드" },
      result: "이제 어디서나 이 네 코드가 들리기 시작할 거예요.",
      skill: "코드 네 개 돌리기",
      title: "코드 네 개, 노래 수백 곡",
    },
    "fourth-chord": {
      bridge: { text: "원하는 만큼 느리게 가세요.", title: "세 코드를 이어서" },
      canDo: "세 코드를 이어서 치기",
      newThing: { text: "천천히 하세요. 손가락을 하나씩 올려요.", title: "모양 하나 더" },
      result: "돌아올 때마다 모양이 더 빨리 잡혀요.",
      skill: "네 번째 코드",
      title: "네 번째 코드",
    },
    "fourth-note": {
      bridge: {
        text: "새 음은 먼저 혼자, 그다음 아는 음 옆에 나와요.",
        title: "올라갔다 내려오기",
      },
      canDo: "네 음을 올라갔다 내려오기",
      newThing: { text: "이미 아는 세 음 바로 다음에 있어요.", title: "네 번째 음" },
      result: "곡은 대부분 이렇게 한 걸음씩 움직여요.",
      skill: "네 번째 음",
      title: "음 하나 더",
    },
    "happy-birthday": {
      bridge: { text: "조금씩 익힌 다음 박자를 지키세요.", title: "다음 파티를 위해" },
      canDo: "‘생일 축하합니다’ 연주하기",
      newThing: {
        text: "이미 외우고 있는 곡이에요. 큰 도약은 나중에 나와요.",
        title: "앞부분을 들어 보세요",
      },
      result: "누군가의 생일은 늘 다가오고 있어요.",
      skill: "생일 축하합니다",
      title: "생일 축하합니다",
    },
    "hold-and-rest": {
      bridge: { text: "조용한 박도 다른 박과 길이가 같아요.", title: "빈 곳을 세세요" },
      canDo: "긴 음은 이어 가고 쉼표에서는 조용히 하기",
      newThing: { text: "쉼표는 소리 없는 박이에요. 계속 세세요.", title: "조용함도 한 박" },
      result: "조용함도 음악의 일부예요.",
      skill: "긴 음과 쉼표",
      title: "길게, 그리고 쉬기",
    },
    "jingle-bells": {
      bridge: { text: "앞부분이 새로운 끝과 함께 돌아와요.", title: "앞부분, 그리고 전체" },
      canDo: "‘징글벨’ 후렴 연주하기",
      newThing: {
        text: "바로 알아들을 거예요. 음은 다섯 개면 돼요.",
        title: "앞부분을 들어 보세요",
      },
      result: "같은 음이 계속 돌아와요. 그래서 귀에 남아요.",
      skill: "징글벨",
      title: "징글벨",
    },
    jump: {
      bridge: {
        text: "오늘은 새로 찾을 음이 없어요. 순서만 바뀌어요.",
        title: "같은 음, 다른 순서",
      },
      canDo: "한 음을 건너뛰어 맞는 음에 닿기",
      newThing: {
        text: "첫 음에서 끝 음으로 가요. 움직이기 전에 먼저 보세요.",
        title: "가운데 음을 넘어서",
      },
      result: "곡에서는 음이 늘 이렇게 건너뛰어요.",
      skill: "한 음 건너뛰기",
      title: "한 음 건너뛰기",
    },
    leaps: {
      bridge: { text: "지금 음이 아니라 다음 음을 보세요.", title: "앞을 보세요" },
      canDo: "낮은 음에서 높은 음으로 뛰기",
      newThing: {
        text: "이 음들은 서로 이웃이 아니에요. 떠나기 전에 다음 음을 보세요.",
        title: "건너뛰며 가기",
      },
      result: "앞을 보면 도약이 작게 느껴져요.",
      skill: "더 큰 도약",
      title: "더 큰 도약",
    },
    "left-hand": {
      bridge: { text: "어색할 수 있어요. 누구나 그래요.", title: "오른손은 쉬어요" },
      canDo: "왼손으로 한 곡 치기",
      newThing: {
        text: "같은 곡을 이번에는 왼손으로 해요. 가운뎃손가락부터 시작하세요.",
        title: "다른 쪽 손",
      },
      result: "두 손은 저마다의 속도로 배워요.",
      skill: "왼손",
      title: "왼손으로",
    },
    "long-and-short": {
      bridge: {
        text: "짧은 음은 금방 지나가요. 긴 음은 서두르지 않아요.",
        title: "긴 음은 넉넉하게",
      },
      canDo: "긴 음과 짧은 음의 길이 지키기",
      newThing: {
        text: "프랑스의 옛 노래예요. 어떤 음은 다른 음보다 두 배 길어요.",
        title: "한 번 들어 보세요",
      },
      result: "긴 음이 있어야 곡이 숨을 쉬어요.",
      skill: "긴 음과 짧은 음",
      title: "긴 음과 짧은 음",
    },
    "mary-had-a-little-lamb": {
      bridge: { text: "끝부분을 먼저 따로 해 봐요.", title: "처음부터 끝까지" },
      canDo: "짧은 곡을 처음부터 끝까지 연주하기",
      newThing: {
        text: "불러 본 노래일지도 몰라요. 음은 이미 다 알고 있어요.",
        title: "한 번 들어 보세요",
      },
      result: "첫 음부터 끝 음까지, 온전한 한 곡이에요.",
      skill: "첫 곡",
      title: "나의 첫 곡",
    },
    "more-notes": {
      bridge: {
        text: "먼저 혼자, 그다음 아는 음들 사이에 나와요.",
        title: "새 음과 아는 음을 함께",
      },
      canDo: "아는 음에 새 음 더하기",
      newThing: { text: "이미 아는 음 옆에 있어요.", title: "새로운 음" },
      result: "새 음이 하나 늘 때마다 더 많은 곡이 열려요.",
      skill: "새로운 음",
      title: "새로운 음",
    },
    "next-notes": {
      bridge: { text: "마지막 부분은 ‘생일 축하합니다’의 첫머리예요.", title: "모두가 아는 노래" },
      canDo: "‘생일 축하합니다’의 첫머리 연주하기",
      newThing: { text: "이제 앞으로 나올 곡의 음이 모두 갖춰져요.", title: "거의 다 왔어요" },
      result: "앞으로 나올 곡의 음이 이제 다 있어요.",
      skill: "생일 축하 노래의 첫머리",
      title: "생일 축하 노래의 첫머리",
    },
    "ode-in-time": {
      bridge: { text: "음을 놓쳐도 다음 음에서 들어가면 돼요.", title: "계속 가세요" },
      canDo: "한 곡 전체를 박자에 맞추기",
      newThing: {
        text: "첫 음은 조금 더 머물러요. 다음 음은 빨라요.",
        title: "긴 음 하나, 짧은 음 하나",
      },
      result: "멈추지 않고 가야 음악이 돼요.",
      skill: "박자에 맞춘 한 곡",
      title: "박자에 맞춘 환희의 송가",
    },
    "ode-to-joy": {
      bridge: { text: "앞뒤가 거의 같아요. 끝만 달라요.", title: "앞, 뒤, 그리고 전체" },
      canDo: "‘환희의 송가’ 연주하기",
      newThing: {
        text: "베토벤의 이 선율은 이미 아는 다섯 음만 써요.",
        title: "앞부분을 들어 보세요",
      },
      result: "이백 년 동안 사랑받아 온 선율이에요.",
      skill: "환희의 송가",
      title: "환희의 송가",
    },
    "on-the-beat": {
      bridge: {
        text: "넷을 세고 들어가요. 하나 놓치면 다음 박에 들어가세요.",
        title: "이제 음악이 움직여요",
      },
      canDo: "고른 박자 따라가기",
      newThing: { text: "발걸음처럼 음마다 박에 맞춰요.", title: "하나, 둘, 셋, 넷" },
      result: "고른 박자에는 저절로 발이 움직여요.",
      skill: "박자 지키기",
      title: "박자 지키기",
    },
    saints: {
      bridge: { text: "천천히 익힌 다음 박자를 지키세요.", title: "행진하는 노래" },
      canDo: "‘성자의 행진’ 연주하기",
      newThing: { text: "같은 몇 음이 줄마다 첫머리를 열어요.", title: "앞부분을 들어 보세요" },
      result: "거리의 악대가 백 년 동안 이 곡에 맞춰 행진했어요.",
      skill: "성자의 행진",
      title: "성자의 행진",
    },
    "second-chord": {
      bridge: {
        text: "빠른 것보다 차분하게 바꾸는 것이 중요해요.",
        title: "한 코드, 그리고 다른 코드",
      },
      canDo: "두 코드 사이 오가기",
      newThing: { text: "움직이기 전에 손가락마다 갈 곳을 보세요.", title: "새로운 모양" },
      result: "오늘의 느린 전환이 내일은 빨라져요.",
      skill: "코드 바꾸기",
      title: "두 번째 코드",
    },
    "second-note": {
      bridge: {
        text: "음 사이에서 서두르지 마세요. 시간은 넉넉해요.",
        title: "하나, 그리고 다른 하나",
      },
      canDo: "두 음 사이 오가기",
      newThing: { text: "무엇이 바뀌고 무엇이 그대로인지 보세요.", title: "두 번째 음" },
      result: "모든 곡은 이런 움직임으로 이루어져요.",
      skill: "두 음",
      title: "두 음",
    },
    "sixth-note": {
      bridge: { text: "마지막 부분은 ‘작은 별’의 첫머리예요.", title: "새 곡이 열려요" },
      canDo: "여섯 번째 음까지 갔다가 돌아오기",
      newThing: { text: "이미 아는 다섯 음 바로 다음에 있어요.", title: "한 걸음 더" },
      result: "여섯 음 안에 누구나 아는 곡이 여럿 있어요.",
      skill: "여섯 번째 음",
      title: "여섯 번째 음",
    },
    steady: {
      bridge: { text: "모든 음에 같은 길이와 같은 힘을 주세요.", title: "오늘은 천천히가 좋아요" },
      canDo: "음이 바뀌어도 같은 소리 지키기",
      newThing: {
        text: "음 하나하나를 충분히 울리세요. 끝나면 다음 음이에요.",
        title: "길고 고르게",
      },
      result: "고른 음은 어떤 빠르기에서도 듣기 좋아요.",
      skill: "고른 소리",
      title: "고른 소리",
    },
    strum: {
      bridge: {
        text: "넷을 세고 들어가요. 하나 놓치면 다음 박에 들어가세요.",
        title: "이제 음악이 움직여요",
      },
      canDo: "박마다 한 번씩 줄 쓸어내리기",
      newThing: { text: "발걸음처럼 박에 맞춰 줄을 쳐요.", title: "하나, 둘, 셋, 넷" },
      result: "고른 박자에는 저절로 발이 움직여요.",
      skill: "박자에 맞춘 스트럼",
      title: "박자 지키기",
    },
    "strum-twice": {
      bridge: { text: "치지 않을 때도 손을 계속 흔드세요.", title: "손목은 부드럽게" },
      canDo: "박에 맞춰 아래위로 줄 치기",
      newThing: { text: "박에는 아래로, 그 사이에는 위로 쳐요.", title: "한 박에 두 번" },
      result: "이 흔들림이 많은 노래의 소리예요.",
      skill: "다운 업 스트럼",
      title: "아래로, 위로",
    },
    "third-chord": {
      bridge: { text: "모든 손가락을 함께 움직여 보세요.", title: "왔다 갔다" },
      canDo: "세 번째 코드로 바꿨다가 돌아오기",
      newThing: { text: "손가락을 하나씩 올린 다음 한꺼번에 울리세요.", title: "또 다른 모양" },
      result: "코드 세 개면 수천 곡을 칠 수 있어요.",
      skill: "세 번째 코드",
      title: "세 번째 코드",
    },
    "third-note": {
      bridge: { text: "마지막 부분은 어쩌면 아는 노래의 첫머리예요.", title: "이제 곡이 돼요" },
      canDo: "세 음과 곡의 첫머리 연주하기",
      newThing: {
        text: "먼저 그 음만 찾아보세요. 그다음 앞의 두 음과 만나요.",
        title: "세 번째 음",
      },
      result: "이 세 음은 진짜 곡의 첫머리예요.",
      skill: "세 음",
      title: "세 음으로 한 곡",
    },
    twinkle: {
      bridge: { text: "그다음 처음부터 끝까지 이어 가요.", title: "가운데 먼저" },
      canDo: "‘작은 별’ 연주하기",
      newThing: { text: "시작과 끝이 똑같은 곡이에요.", title: "한 번 들어 보세요" },
      result: "끝이 처음과 같아서 익힐 것이 적어요.",
      skill: "작은 별",
      title: "작은 별",
    },
    "twinkle-in-time": {
      bridge: { text: "두 번째는 조금 더 빨라요.", title: "느리게, 그다음 빠르게" },
      canDo: "같은 곡을 느리게, 그다음 더 빠르게 하기",
      newThing: { text: "이미 아는 곡이에요. 이제 박자에 맞춰 가요.", title: "먼저 느리게" },
      result: "빠르기는 느림에서 시작돼요.",
      skill: "빨라지기",
      title: "작은 별, 조금 더 빠르게",
    },
    "two-per-beat": {
      bridge: { text: "“하나 그리고 둘 그리고” 하면서 가 보세요.", title: "머릿속으로 세세요" },
      canDo: "한 박에 두 음 넣기",
      newThing: { text: "박은 그대로예요. 두 음이 한 박을 나눠 가져요.", title: "두 배로 빠르게" },
      result: "첫 곡이 두 배 빨라졌어요.",
      skill: "한 박에 두 음",
      title: "한 박에 두 음",
    },
    "wide-leaps": {
      bridge: { text: "마지막 부분은 ‘어메이징 그레이스’의 첫머리예요.", title: "올라갈 준비" },
      canDo: "가장 낮은 음에서 높은 음까지 갔다가 돌아오기",
      newThing: { text: "선율이 큰 걸음으로 올랐다가 다시 내려와요.", title: "긴 오르막" },
      result: "크게 오르는 곳에서 곡의 감정이 살아나요.",
      skill: "넓은 도약",
      title: "낮은 음에서 높은 음으로",
    },
  },
  tunes: {
    "amazing-grace": "어메이징 그레이스",
    "au-clair-de-la-lune": "달빛 아래에서",
    "happy-birthday": "생일 축하합니다",
    "jingle-bells": "징글벨",
    "mary-had-a-little-lamb": "비행기",
    "ode-to-joy": "환희의 송가",
    twinkle: "작은 별",
    "when-the-saints": "성자의 행진",
  },
};
