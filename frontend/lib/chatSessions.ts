import type { ChatSessionSummary } from "./types";

const SESSIONS_KEY = "kb_chat_sessions";
const MAX_TITLE_LENGTH = 48;

export function getSessions(): ChatSessionSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatSessionSummary[];
    return parsed.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  } catch {
    return [];
  }
}

function saveSessions(sessions: ChatSessionSummary[]) {
  window.localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

/** Registers a new session or bumps an existing one's timestamp, using the
 * first question as the display title (ChatGPT-style). */
export function upsertSession(sessionId: string, firstQuestion: string): ChatSessionSummary[] {
  const sessions = getSessions();
  const existing = sessions.find((s) => s.sessionId === sessionId);
  const now = new Date().toISOString();

  if (existing) {
    existing.updatedAt = now;
  } else {
    const title =
      firstQuestion.length > MAX_TITLE_LENGTH
        ? `${firstQuestion.slice(0, MAX_TITLE_LENGTH).trim()}…`
        : firstQuestion;
    sessions.unshift({ sessionId, title, updatedAt: now });
  }

  saveSessions(sessions);
  return getSessions();
}

export function removeSession(sessionId: string): ChatSessionSummary[] {
  const sessions = getSessions().filter((s) => s.sessionId !== sessionId);
  saveSessions(sessions);
  return sessions;
}
