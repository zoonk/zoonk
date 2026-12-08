import { type SupportedLocale, getSupportedLocaleFromLanguage } from "./locale";

type CourseLevel = "advanced" | "beginner" | "intermediate" | "overview";

/** A practitioner course's first band is its field's essentials, never a beginner's. */
type LevelName = CourseLevel | "essentials";

/**
 * Content, not interface copy: a course plan stores them as its phase names, and a certificate's
 * own words use them in the certificate's language.
 */
const COURSE_LEVEL_NAMES: Readonly<Record<SupportedLocale, Record<LevelName, string>>> = {
  de: {
    advanced: "Fortgeschritten",
    beginner: "Anfänger",
    essentials: "Grundlagen",
    intermediate: "Mittelstufe",
    overview: "Überblick",
  },
  en: {
    advanced: "Advanced",
    beginner: "Beginner",
    essentials: "Essentials",
    intermediate: "Intermediate",
    overview: "Overview",
  },
  es: {
    advanced: "Avanzado",
    beginner: "Principiante",
    essentials: "Fundamentos",
    intermediate: "Intermedio",
    overview: "Panorama general",
  },
  fr: {
    advanced: "Avancé",
    beginner: "Débutant",
    essentials: "Fondamentaux",
    intermediate: "Intermédiaire",
    overview: "Vue d’ensemble",
  },
  it: {
    advanced: "Avanzato",
    beginner: "Principiante",
    essentials: "Fondamenti",
    intermediate: "Intermedio",
    overview: "Panoramica",
  },
  ja: {
    advanced: "上級",
    beginner: "初級",
    essentials: "基礎",
    intermediate: "中級",
    overview: "概要",
  },
  ko: {
    advanced: "고급",
    beginner: "초급",
    essentials: "핵심",
    intermediate: "중급",
    overview: "개요",
  },
  pl: {
    advanced: "Zaawansowany",
    beginner: "Początkujący",
    essentials: "Podstawy",
    intermediate: "Średnio zaawansowany",
    overview: "Przegląd",
  },
  pt: {
    advanced: "Avançado",
    beginner: "Iniciante",
    essentials: "Fundamentos",
    intermediate: "Intermediário",
    overview: "Visão geral",
  },
  tr: {
    advanced: "İleri seviye",
    beginner: "Başlangıç",
    essentials: "Temel bilgiler",
    intermediate: "Orta seviye",
    overview: "Genel bakış",
  },
};

export function getCourseLevelNames(
  language: string,
  audience?: string | null,
): Readonly<Record<CourseLevel, string>> {
  const { essentials, ...names } = COURSE_LEVEL_NAMES[getSupportedLocaleFromLanguage(language)];
  return audience === "practitioner" ? { ...names, beginner: essentials } : names;
}
