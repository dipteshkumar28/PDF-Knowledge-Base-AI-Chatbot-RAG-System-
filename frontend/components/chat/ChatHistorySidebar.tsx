"use client";

import { useState } from "react";
import { Plus, MessagesSquare, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import type { ChatSessionSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function ChatHistorySidebar({
  sessions,
  activeSessionId,
  onNewChat,
  onSelectSession,
  onDeleteSession,
}: {
  sessions: ChatSessionSummary[];
  activeSessionId?: string;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}) {
  const [historyOpen, setHistoryOpen] = useState(true);

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-ink-900/10 bg-white">
      <div className="p-3">
        <Button variant="outline" className="w-full justify-center" onClick={onNewChat}>
          <Plus className="h-4 w-4" />
          New Chat
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3">
        <button
          onClick={() => setHistoryOpen((v) => !v)}
          className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-2 text-xs font-semibold uppercase tracking-wide text-ink-700/50 hover:text-ink-700"
        >
          {historyOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          All Chat History
        </button>

        {historyOpen && (
          <div className="mt-1 space-y-0.5">
            {sessions.length === 0 ? (
              <p className="px-2 py-2 text-sm text-ink-700/40">No conversations yet.</p>
            ) : (
              sessions.map((session) => (
                <div
                  key={session.sessionId}
                  className={cn(
                    "group flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors",
                    session.sessionId === activeSessionId
                      ? "bg-teal-500/10 text-teal-700"
                      : "text-ink-900 hover:bg-ink-900/5"
                  )}
                >
                  <button
                    onClick={() => onSelectSession(session.sessionId)}
                    className="flex flex-1 items-center gap-2 overflow-hidden text-left"
                  >
                    <MessagesSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span className="truncate">{session.title}</span>
                  </button>
                  <button
                    onClick={() => onDeleteSession(session.sessionId)}
                    className="shrink-0 opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100"
                    title="Remove from history"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
