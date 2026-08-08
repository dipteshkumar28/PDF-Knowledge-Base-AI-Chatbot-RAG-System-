export function SuggestedQuestions({
  questions,
  onSelect,
}: {
  questions: string[];
  onSelect: (question: string) => void;
}) {
  if (!questions.length) return null;

  return (
    <div className="mt-3 border-t border-ink-900/10 pt-3">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-700/50">
        Suggested questions
      </p>
      <div className="flex flex-wrap gap-2">
        {questions.map((q) => (
          <button
            key={q}
            onClick={() => onSelect(q)}
            className="rounded-full border border-teal-500/30 bg-teal-500/5 px-3 py-1.5 text-left text-sm text-teal-700 transition-colors hover:bg-teal-500/10"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
