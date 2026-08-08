"use client";

import { useCallback, useRef, useState } from "react";
import { askQuestionStream, getChatHistory } from "@/lib/api";
import type { ChatMessage } from "@/lib/types";

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export interface UseChatStreamOptions {
  /** Called once a sessionId is known for a freshly sent question (new or existing session). */
  onSessionResolved?: (sessionId: string, firstQuestion: string) => void;
}

export function useChatStream(options: UseChatStreamOptions = {}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined);
  const sessionIdRef = useRef<string | undefined>(undefined);

  const send = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || isSending) return; // guards against unnecessary duplicate submits

      const userMessage: ChatMessage = { id: newId(), role: "user", content: trimmed };
      const assistantId = newId();
      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        isStreaming: true,
      };

      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setIsSending(true);

      await askQuestionStream(sessionIdRef.current, trimmed, {
        onSession: (sessionId) => {
          const isNewSession = sessionIdRef.current !== sessionId;
          sessionIdRef.current = sessionId;
          setActiveSessionId(sessionId);
          if (isNewSession) {
            options.onSessionResolved?.(sessionId, trimmed);
          }
        },
        onChunk: (text) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + text } : m))
          );
        },
        onFinal: (final) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: final.answer,
                    sources: final.sources,
                    suggestedQuestions: final.suggestedQuestions,
                    isStreaming: false,
                  }
                : m
            )
          );
          setIsSending(false);
        },
        onError: (message) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: message, isError: true, isStreaming: false }
                : m
            )
          );
          setIsSending(false);
        },
      });
    },
    [isSending, options]
  );

  /** Clears the board for a brand-new conversation (ChatGPT-style "New Chat"). */
  const startNewChat = useCallback(() => {
    sessionIdRef.current = undefined;
    setActiveSessionId(undefined);
    setMessages([]);
  }, []);

  /** Loads a previously saved session's full transcript from the backend. */
  const loadSession = useCallback(async (sessionId: string) => {
    setIsLoadingHistory(true);
    try {
      const res = await getChatHistory(sessionId);
      const hydrated: ChatMessage[] = res.data.flatMap((turn) => [
        { id: `${turn._id}-q`, role: "user" as const, content: turn.question },
        {
          id: `${turn._id}-a`,
          role: "assistant" as const,
          content: turn.answer,
          sources: turn.sources,
          suggestedQuestions: turn.suggestedQuestions,
        },
      ]);
      sessionIdRef.current = sessionId;
      setActiveSessionId(sessionId);
      setMessages(hydrated);
    } catch {
      // If history can't be loaded (e.g. cleared server-side), start fresh
      // rather than leaving the UI stuck.
      sessionIdRef.current = sessionId;
      setActiveSessionId(sessionId);
      setMessages([]);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  return {
    messages,
    send,
    isSending,
    isLoadingHistory,
    activeSessionId,
    startNewChat,
    loadSession,
  };
}
