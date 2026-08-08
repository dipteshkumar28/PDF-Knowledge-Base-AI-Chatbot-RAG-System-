import json
import logging
from typing import List

logger = logging.getLogger("utils.text")


def strip_code_fence(raw: str) -> str:
    """Strips ```json / ``` fences some LLMs wrap structured output in."""
    text = raw.strip()
    text = text.removeprefix("```json").removeprefix("```").removesuffix("```")
    return text.strip()


def parse_question_list(raw: str, max_items: int) -> List[str]:
    """Parses the LLM's JSON-array-of-strings output for suggested questions,
    degrading to an empty list on any malformed response instead of raising."""
    try:
        parsed = json.loads(strip_code_fence(raw))
        questions = [q.strip() for q in parsed if isinstance(q, str) and q.strip()]
        return questions[:max_items]
    except Exception as exc:
        logger.warning("Failed to parse suggested questions JSON, returning empty list: %s", exc)
        return []


def collapse_whitespace(text: str) -> str:
    return " ".join(text.split())
