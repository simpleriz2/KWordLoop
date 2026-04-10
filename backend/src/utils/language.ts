import { HttpError } from "../lib/errors";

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

export const resolveWordLanguages = (input: {
  sourceText: string;
  targetText: string;
  sourceLang?: SupportedLanguage;
  targetLang?: SupportedLanguage;
}) => {
  const sourceLang = input.sourceLang ?? detectLanguage(input.sourceText);
  const targetLang = input.targetLang ?? detectLanguage(input.targetText);

  if (!sourceLang || !targetLang) {
    throw new HttpError(
      400,
      "Could not determine the languages for this word pair. Please specify them explicitly.",
    );
  }

  if (sourceLang === targetLang) {
    throw new HttpError(400, "Source and target languages must be different.");
  }

  const pairKey = [sourceLang, targetLang].sort().join(":");

  if (pairKey !== "ko:ru") {
    throw new HttpError(400, "The MVP supports only Russian and Korean word pairs.");
  }

  return {
    sourceLang,
    targetLang,
  };
};

export const getTextByLanguage = (
  word: {
    sourceText: string;
    sourceLang: string;
    targetText: string;
    targetLang: string;
  },
  language: SupportedLanguage,
) => {
  if (word.sourceLang === language) {
    return word.sourceText;
  }

  if (word.targetLang === language) {
    return word.targetText;
  }

  return null;
};
