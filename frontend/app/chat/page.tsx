"use client";

import { useEffect, useRef, useState } from "react";
import { SendHorizonal, BookOpenText } from "lucide-react";
import { useChatStream } from "@/hooks/useChatStream";
import { getSessions, upsertSession, removeSession } from "@/lib/chatSessions";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { ChatHistorySidebar } from "@/components/chat/ChatHistorySidebar";
import { AuthControls } from "@/components/chat/AuthControls";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import type { ChatSessionSummary } from "@/lib/types";

export default function ChatPage() {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const { messages, send, isSending, isLoadingHistory, activeSessionId, startNewChat, loadSession } =
    useChatStream({
      onSessionResolved: (sessionId, firstQuestion) => {
        setSessions(upsertSession(sessionId, firstQuestion));
      },
    });
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSessions(getSessions());
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  function handleSend() {
    if (!input.trim()) return;
    send(input);
    setInput("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleDeleteSession(sessionId: string) {
    setSessions(removeSession(sessionId));
    if (sessionId === activeSessionId) {
      startNewChat();
    }
  }

  return (
    <div className="flex h-screen bg-paper-50">
      <ChatHistorySidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        onNewChat={startNewChat}
        onSelectSession={loadSession}
        onDeleteSession={handleDeleteSession}
      />

      <main className="flex h-screen flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-ink-900/10 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-teal-500/10 text-teal-600">
              <BookOpenText className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base font-semibold text-ink-950">RAG Chatbot</p>
              <p className="text-xs text-ink-700/60">
                Ask about your documents — or anything else
              </p>
            </div>
          </div>
          <AuthControls />
        </header>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-6 py-6">
          {isLoadingHistory ? (
            <p className="pt-16 text-center text-sm text-ink-700/50">Loading conversation…</p>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-md pt-16 text-center animate-fade-in">
              <BookOpenText className="mx-auto mb-3 h-8 w-8 text-teal-500/40" />
              <p className="font-display text-lg text-ink-900">Ask me anything</p>
              <p className="mt-1 text-sm text-ink-700/60">
                I'll ground answers in your uploaded documents when I can, and fall back to
                general knowledge otherwise — like current-events questions or "what's the
                capital of India".
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-4">
              {messages.map((m) => (
                <MessageBubble key={m.id} message={m} onSelectSuggestion={(q) => send(q)} />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-ink-900/10 bg-white px-6 py-4">
          <div className="mx-auto flex max-w-3xl items-end gap-3">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question…"
              rows={1}
              className="max-h-32 flex-1 resize-none"
            />
            <Button
              variant="primary"
              className="bg-teal-600 hover:bg-teal-500 focus-visible:ring-teal-500"
              size="icon"
              disabled={isSending || !input.trim()}
              onClick={handleSend}
            >
              <SendHorizonal className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
