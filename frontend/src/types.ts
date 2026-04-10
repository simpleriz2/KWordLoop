export type ClientIdentity = {
  telegramId: string;
  username: string;
  displayName: string;
  initData?: string;
  platform: "telegram" | "browser";
};

export type Overview = {
  totalWords: number;
  dueWords: number;
  totalReviews: number;
  successRate: number;
};

export type UserProfile = {
  id: string;
  telegramId: string;
  username: string;
  isTelegramUser: boolean;
};

export type MeResponse = {
  user: UserProfile;
  overview: Overview;
};

export type WordItem = {
  id: string;
  sourceText: string;
  sourceLang: "ru" | "ko";
  targetText: string;
  targetLang: "ru" | "ko";
  createdAt: string;
  updatedAt: string;
  progress: {
    box: number;
    score: number;
    correctAnswers: number;
    wrongAnswers: number;
    lastReview: string | null;
    nextReview: string | null;
    isDue: boolean;
  } | null;
};

export type ReviewMode =
  | "RU_TO_KO_INPUT"
  | "RU_TO_KO_CHOICES"
  | "KO_TO_RU_INPUT"
  | "KO_TO_RU_CHOICES";

export type ReviewQuestion = {
  sessionId: string;
  mode: ReviewMode;
  modeLabel: string;
  wordId: string;
  promptText: string;
  answerKind: "input" | "choices";
  promptLanguage: "ru" | "ko";
  answerLanguage: "ru" | "ko";
  options?: string[];
  box: number;
  boxLabel: string;
  pair: {
    sourceText: string;
    sourceLang: "ru" | "ko";
    targetText: string;
    targetLang: "ru" | "ko";
  };
};

export type StartReviewResponse = {
  sessionId: string;
  mode: ReviewMode;
  modeLabel: string;
  question: ReviewQuestion | null;
  completed: boolean;
  summary?: {
    answers: number;
    correctAnswers: number;
    wrongAnswers: number;
  };
};

export type AnswerReviewResponse = {
  sessionId: string;
  result: {
    isCorrect: boolean;
    submittedAnswer: string;
    correctAnswer: string;
    previousBox: number;
    nextBox: number;
    nextBoxLabel: string;
    score: number;
    nextReview: string | null;
    message: string;
  };
  remaining: number;
};

export type StatsResponse = {
  overview: Overview;
  wordsByBox: Record<number, number>;
  hardestWords: Array<{
    wordId: string;
    label: string;
    box: number;
    score: number;
    wrongAnswers: number;
    correctAnswers: number;
    successRate: number;
    nextReview: string | null;
    isDue: boolean;
  }>;
  lastAnswers: Array<{
    id: string;
    createdAt: string;
    wasCorrect: boolean;
    submittedAnswer: string | null;
    correctAnswer: string;
    promptText: string;
    mode: ReviewMode;
    modeLabel: string;
    wordLabel: string;
  }>;
};
