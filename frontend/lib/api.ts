import type { AuthUser, ChatTurn, DashboardStats, DocumentRecord, Paginated, SourceRef } from "./types";

const API_URL = "http://localhost:5000/api";
const TOKEN_KEY = "rag_admin_token";
const USER_KEY = "rag_admin_user";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function getUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setUser(user: AuthUser) {
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

/** Persists both the token and user in one call after login/signup. */
export function setSession(token: string, user: AuthUser) {
  setToken(token);
  setUser(user);
}

export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

class ApiRequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (options.auth) {
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (err) {
    throw new ApiRequestError(0, "Could not reach the server. Check your connection and try again.");
  }

  const contentType = res.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await res.json() : null;

  if (!res.ok) {
    throw new ApiRequestError(res.status, body?.message || `Request failed (${res.status})`);
  }
  return body as T;
}

// ---- Auth ----------------------------------------------------------------
export async function login(email: string, password: string) {
  return request<{ success: true; data: { token: string; user: AuthUser } }>(
    "/admin/auth/login",
    { method: "POST", body: JSON.stringify({ email, password }) }
  );
}

export async function signup(name: string, email: string, password: string) {
  return request<{ success: true; data: { token: string; user: AuthUser } }>(
    "/admin/auth/signup",
    { method: "POST", body: JSON.stringify({ name, email, password }) }
  );
}

// ---- Documents -------------------------------------------------------------
export async function uploadDocument(file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return request<{ success: true; data: DocumentRecord }>("/admin/documents/upload", {
    method: "POST",
    body: formData,
    auth: true,
  });
}

export async function listDocuments(search = "", page = 1, limit = 20) {
  const params = new URLSearchParams({ search, page: String(page), limit: String(limit) });
  return request<Paginated<DocumentRecord>>(`/admin/documents?${params}`, { auth: true });
}

export async function deleteDocument(id: string) {
  return request<{ success: true }>(`/admin/documents/${id}`, { method: "DELETE", auth: true });
}

export async function reprocessDocument(id: string) {
  return request<{ success: true; data: DocumentRecord }>(`/admin/documents/${id}/reprocess`, {
    method: "POST",
    auth: true,
  });
}

// ---- Dashboard -------------------------------------------------------------
export async function getDashboardStats() {
  return request<{ success: true; data: DashboardStats }>("/admin/dashboard", { auth: true });
}

// ---- Chat -------------------------------------------------------------------
export interface StreamCallbacks {
  onSession?: (sessionId: string) => void;
  onChunk?: (text: string) => void;
  onFinal?: (final: { answer: string; sources: SourceRef[]; suggestedQuestions: string[] }) => void;
  onError?: (message: string) => void;
}

/**
 * Consumes the backend's Server-Sent-Events style stream
 * (POST /api/chat/ask) which itself is fed token-by-token from the Python AI
 * service over Redis Pub/Sub.
 */
export async function askQuestionStream(
  sessionId: string | undefined,
  question: string,
  callbacks: StreamCallbacks
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/chat/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, question }),
    });
  } catch (err) {
    callbacks.onError?.("Could not reach the server. Check your connection and try again.");
    return;
  }

  if (!res.ok || !res.body) {
    callbacks.onError?.(`Request failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split("\n\n");
    buffer = events.pop() || "";

    for (const rawEvent of events) {
      const lines = rawEvent.split("\n");
      let eventName = "message";
      let dataLine = "";
      for (const line of lines) {
        if (line.startsWith("event: ")) eventName = line.slice(7).trim();
        if (line.startsWith("data: ")) dataLine = line.slice(6);
      }
      if (!dataLine) continue;
      try {
        const data = JSON.parse(dataLine);
        if (eventName === "session") callbacks.onSession?.(data.sessionId);
        else if (eventName === "chunk") callbacks.onChunk?.(data.content);
        else if (eventName === "final") callbacks.onFinal?.(data);
        else if (eventName === "error") callbacks.onError?.(data.message);
      } catch {
        // ignore malformed partial event
      }
    }
  }
}

export async function getChatHistory(sessionId: string) {
  return request<{ success: true; data: ChatTurn[] }>(`/chat/history/${sessionId}`);
}

export { ApiRequestError };
