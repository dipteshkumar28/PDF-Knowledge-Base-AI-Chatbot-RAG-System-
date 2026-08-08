import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookMarked } from "lucide-react";
import type { ChatMessage } from "@/lib/types";
import { TypingIndicator } from "./TypingIndicator";
import { SuggestedQuestions } from "./SuggestedQuestions";
import { cn } from "@/lib/utils";

export function MessageBubble({
  message,
  onSelectSuggestion,
}: {
  message: ChatMessage;
  onSelectSuggestion: (q: string) => void;
}) {
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="flex justify-end animate-fade-in">
        <div className="max-w-[75%] rounded-2xl rounded-tr-sm bg-ink-900 px-4 py-2.5 text-sm text-paper-50">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start animate-fade-in">
      <div
        className={cn(
          "max-w-[80%] rounded-2xl rounded-tl-sm border px-4 py-3 text-sm",
          message.isError
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-ink-900/10 bg-white text-ink-900"
        )}
      >
        {message.content ? (
          <div className="prose prose-sm max-w-none prose-p:my-1.5 prose-headings:font-display prose-pre:bg-ink-950 prose-pre:text-paper-50">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {message.content}
            </ReactMarkdown>
          </div>
        ) : (
          <TypingIndicator />
        )}

        {!message.isError && message.sources && message.sources.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-ink-900/10 pt-3">
            {message.sources.map((s, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1.5 rounded-md bg-ink-900/5 px-2 py-1 font-mono text-xs text-ink-700/70"
              >
                <BookMarked className="h-3 w-3" />
                {s.documentName}
                {s.pageNumber ? `, p.${s.pageNumber}` : ""}
              </span>
            ))}
          </div>
        )}

        {!message.isError && !message.isStreaming && message.suggestedQuestions && (
          <SuggestedQuestions questions={message.suggestedQuestions} onSelect={onSelectSuggestion} />
        )}
      </div>
    </div>
  );
}
