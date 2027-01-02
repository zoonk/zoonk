import { type CountryHelp } from "./help-line";

export const ASIA_PACIFIC = {
  AU: {
    ambulance: "000",
    lines: {
      harassment: [],
      selfHarm: [{ call: "13 11 14", name: "Lifeline", url: "https://www.lifeline.org.au/" }],
      violence: [{ call: "1800 737 732", name: "1800RESPECT", url: "https://1800respect.org.au/" }],
    },
    police: "000",
  },
  JP: {
    ambulance: "119",
    lines: {
      harassment: [
        {
          call: null,
          name: "総合労働相談コーナー",
          url: "https://www.mhlw.go.jp/general/seido/chihou/kaiketu/soudan.html",
        },
      ],
      selfHarm: [
        {
          call: "0120-061-338",
          name: "#いのちSOS",
          url: "https://www.mhlw.go.jp/mamorouyokokoro/soudan/tel/",
        },
      ],
      violence: [
        {
          call: "#8008",
          name: "DV相談ナビ",
          url: "https://www.gender.go.jp/policy/no_violence/dv_navi/index.html",
        },
      ],
    },
    police: "110",
  },
  KR: {
    ambulance: "119",
    lines: {
      harassment: [],
      selfHarm: [
        { call: "109", name: "자살예방상담전화", url: "https://findahelpline.com/countries/kr" },
      ],
      violence: [{ call: "1366", name: "여성긴급전화", url: "https://www.women1366.kr/" }],
    },
    police: "112",
  },
  NZ: {
    ambulance: "111",
    lines: {
      harassment: [],
      selfHarm: [{ call: "1737", name: "Need to talk?", url: "https://1737.org.nz/" }],
      violence: [
        { call: "0800 733 843", name: "Women’s Refuge", url: "https://www.womensrefuge.org.nz/" },
      ],
    },
    police: "111",
  },
} satisfies Record<string, CountryHelp>;
