export type SupportedLanguage = "ru" | "ko";

const hangulRegex = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;
const cyrillicRegex = /[А-Яа-яЁё]/;

export const detectLanguage = (value: string): SupportedLanguage | null => {
  if (hangulRegex.test(value)) {
    return "ko";
  }

  if (cyrillicRegex.test(value)) {
    return "ru";
  }

  return null;
};

export const getOppositeLanguage = (language: SupportedLanguage): SupportedLanguage => {
  return language === "ru" ? "ko" : "ru";
};
