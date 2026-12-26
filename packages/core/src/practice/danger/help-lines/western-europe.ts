import { type CountryHelp, type HelpLine } from "./help-line";

const HILFETELEFON: HelpLine = {
  call: "116 016",
  name: "Hilfetelefon Gewalt gegen Frauen",
  url: "https://www.hilfetelefon.de/",
};

export const WESTERN_EUROPE = {
  AT: {
    ambulance: "112",
    lines: {
      harassment: [
        {
          call: "0800 206 119",
          name: "Gleichbehandlungsanwaltschaft",
          url: "https://www.gleichbehandlungsanwaltschaft.gv.at/",
        },
      ],
      selfHarm: [
        { call: "142", name: "Telefonseelsorge", url: "https://findahelpline.com/countries/at" },
      ],
      violence: [
        {
          call: "0800 222 555",
          name: "Frauenhelpline gegen Gewalt",
          url: "https://www.frauenhelpline.at/",
        },
      ],
    },
    police: "112",
  },
  BE: {
    ambulance: "112",
    lines: {
      harassment: [{ call: "0800 12 800", name: "Unia", url: "https://www.unia.be/" }],
      selfHarm: [
        { call: "1813", name: "Zelfmoordlijn 1813", url: "https://www.zelfmoord1813.be/" },
        {
          call: "0800 32 123",
          name: "Centre de Prévention du Suicide",
          url: "https://www.preventionsuicide.be/",
        },
      ],
      violence: [
        { call: "1712", name: "1712", url: "https://www.1712.be/" },
        {
          call: "0800 30 030",
          name: "Écoute Violences Conjugales",
          url: "https://www.ecouteviolencesconjugales.be/",
        },
      ],
    },
    police: "112",
  },
  CH: {
    ambulance: "144",
    lines: {
      harassment: [],
      selfHarm: [{ call: "143", name: "Die Dargebotene Hand", url: "https://www.143.ch/" }],
      violence: [{ call: "142", name: "Opferhilfe", url: "https://www.bj.admin.ch/de/opferhilfe" }],
    },
    police: "117",
  },
  DE: {
    ambulance: "112",
    lines: {
      harassment: [HILFETELEFON],
      selfHarm: [
        {
          call: "116 123",
          name: "TelefonSeelsorge",
          url: "https://www.telefonseelsorge.de/telefon/",
        },
      ],
      violence: [HILFETELEFON],
    },
    police: "110",
  },
  FR: {
    ambulance: "15",
    lines: {
      harassment: [
        { call: "3928", name: "Défenseur des droits", url: "https://www.antidiscriminations.fr/" },
      ],
      selfHarm: [{ call: "3114", name: "Prévention du suicide", url: "https://3114.fr/" }],
      violence: [
        {
          call: "3919",
          name: "Violences Femmes Info",
          url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F12544",
        },
      ],
    },
    police: "17",
  },
} satisfies Record<string, CountryHelp>;
