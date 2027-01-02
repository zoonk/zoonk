import { type CountryHelp, type HelpLine } from "./help-line";

const SAMARITANS: HelpLine = {
  call: "116 123",
  name: "Samaritans",
  url: "https://www.samaritans.org/how-we-can-help/contact-samaritan/",
};

export const REST_OF_EUROPE = {
  ES: {
    ambulance: "112",
    lines: {
      harassment: [
        {
          call: null,
          name: "Inspección de Trabajo y Seguridad Social",
          url: "https://www.mites.gob.es/itss/web/Atencion_al_Ciudadano/COMO_DENUNCIAR_ITSS.html",
        },
      ],
      selfHarm: [
        { call: "024", name: "Línea 024", url: "https://www.sanidad.gob.es/linea024/home.htm" },
      ],
      violence: [
        {
          call: "016",
          name: "Teléfono 016",
          url: "https://violenciagenero.igualdad.gob.es/informacion-3/recursos/telefono016/",
        },
      ],
    },
    police: "112",
  },
  GB: {
    ambulance: "999",
    lines: {
      harassment: [
        { call: "0300 123 1100", name: "Acas", url: "https://www.gov.uk/pay-and-work-rights" },
      ],
      selfHarm: [SAMARITANS],
      violence: [
        {
          call: "0808 2000 247",
          name: "National Domestic Abuse Helpline",
          url: "https://www.nationaldahelpline.org.uk/",
        },
      ],
    },
    police: "999",
  },
  IE: {
    ambulance: "112",
    lines: {
      harassment: [
        {
          call: "0818 07 4000",
          name: "Citizens Information",
          url: "https://www.citizensinformation.ie/en/employment/equality-in-work/harassment-at-work/",
        },
      ],
      selfHarm: [SAMARITANS],
      violence: [{ call: "1800 341 900", name: "Women’s Aid", url: "https://www.womensaid.ie/" }],
    },
    police: "112",
  },
  IT: {
    ambulance: "118",
    lines: {
      harassment: [],
      selfHarm: [
        {
          call: "02 2327 2327",
          name: "Telefono Amico Italia",
          url: "https://www.telefonoamico.it/",
        },
      ],
      violence: [
        { call: "1522", name: "Numero antiviolenza e stalking", url: "https://www.1522.eu/" },
      ],
    },
    police: "112",
  },
  PL: {
    ambulance: "112",
    lines: {
      harassment: [],
      selfHarm: [
        { call: "116 123", name: "116sos.pl", url: "https://findahelpline.com/countries/pl" },
      ],
      violence: [
        { call: "800 120 002", name: "Niebieska Linia", url: "https://www.niebieskalinia.info/" },
      ],
    },
    police: "112",
  },
  PT: {
    ambulance: "112",
    lines: {
      harassment: [{ call: "800 204 684", name: "CITE", url: "https://cite.gov.pt/contactos" }],
      selfHarm: [
        {
          call: "1411",
          name: "Linha Nacional de Prevenção do Suicídio",
          url: "https://www.sns24.gov.pt/pt/servico/linha-nacional-de-prevencao-do-suicidio/",
        },
      ],
      violence: [
        {
          call: "800 202 148",
          name: "Serviço de Informação às Vítimas de Violência Doméstica",
          url: "https://www.cig.gov.pt/area-portal-da-violencia/portal-violencia-domestica/servico-de-informacao-as-vitimas-de-violencia-domestica/",
        },
      ],
    },
    police: "112",
  },
  TR: {
    ambulance: "112",
    lines: {
      harassment: [{ call: "170", name: "ALO 170", url: "https://www.alo170.gov.tr/" }],
      selfHarm: [],
      violence: [
        {
          call: "183",
          name: "ALO 183",
          url: "https://www.aile.gov.tr/alo-183/alo183pages/hakkinda/",
        },
      ],
    },
    police: "112",
  },
} satisfies Record<string, CountryHelp>;
