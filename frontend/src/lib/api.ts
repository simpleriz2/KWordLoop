import type {
  AnswerReviewResponse,
  ClientIdentity,
  MeResponse,
  ReviewMode,
  StartReviewResponse,
  StatsResponse,
  WordItem,
} from "../types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api";

const createHeaders = (identity: ClientIdentity) => {
  return {
    "Content-Type": "application/json",
    "x-telegram-id": identity.telegramId,
    ...(identity.initData ? { "x-telegram-init-data": identity.initData } : {}),
    "x-telegram-username": identity.username,
    "x-client-platform": identity.platform,
  };
};

const request = async <T>(identity: ClientIdentity, path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      ...createHeaders(identity),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;

    try {
      const errorPayload = (await response.json()) as { message?: string };
      message = errorPayload.message ?? message;
    } catch {
      message = response.statusText || message;
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
};

export const api = {
  getMe(identity: ClientIdentity) {
    return request<MeResponse>(identity, "/me");
  },
  getWords(identity: ClientIdentity) {
    return request<{ words: WordItem[] }>(identity, "/words");
  },
  createWord(
    identity: ClientIdentity,
    payload: {
      sourceText: string;
      targetText: string;
      sourceLang: "ru" | "ko";
      targetLang: "ru" | "ko";
    },
  ) {
    return request<{ word: WordItem }>(identity, "/words", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateWord(
    identity: ClientIdentity,
    wordId: string,
    payload: {
      sourceText: string;
      targetText: string;
      sourceLang: "ru" | "ko";
      targetLang: "ru" | "ko";
    },
  ) {
    return request<{ word: WordItem }>(identity, `/words/${wordId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  deleteWord(identity: ClientIdentity, wordId: string) {
    return request<void>(identity, `/words/${wordId}`, {
      method: "DELETE",
    });
  },
  startReview(identity: ClientIdentity, mode: ReviewMode) {
    return request<StartReviewResponse>(identity, "/test/start", {
      method: "POST",
      body: JSON.stringify({ mode }),
    });
  },
  answerReview(
    identity: ClientIdentity,
    payload: { sessionId: string; wordId: string; answer: string },
  ) {
    return request<AnswerReviewResponse>(identity, "/test/answer", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getNextReviewQuestion(identity: ClientIdentity, sessionId: string) {
    return request<StartReviewResponse>(
      identity,
      `/test/next?sessionId=${encodeURIComponent(sessionId)}`,
    );
  },
  getStats(identity: ClientIdentity) {
    return request<StatsResponse>(identity, "/stats");
  },
};
