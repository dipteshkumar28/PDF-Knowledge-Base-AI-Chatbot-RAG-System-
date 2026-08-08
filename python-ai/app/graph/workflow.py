import logging
from typing import TypedDict, List, Optional, Callable
from langsmith import traceable
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage, SystemMessage 
from langchain_core.runnables import RunnableConfig
from langgraph.graph import StateGraph, END
from dotenv import load_dotenv
from app.config.settings import settings
from app.services import vector_store
from app.utils.text import parse_question_list, collapse_whitespace

load_dotenv()
logger = logging.getLogger("langgraph_workflow")

ANSWER_SYSTEM_PROMPT = (
    "You are a helpful assistant for a knowledge-base chatbot. You may be given context "
    "extracted from the admin's uploaded PDF documents below.\n\n"
    "- If the context is relevant to the question, ground your answer in it and treat it as "
    "the primary source of truth.\n"
    "- If no context is provided, or the context is unrelated to the question, answer the "
    "question yourself using your own general knowledge instead (for example, general trivia, "
    "current events framed generally, definitions, or common facts like capitals). Answer "
    "normally in that case — do not say you don't have information, and do not mention the "
    "knowledge base at all.\n"
    "- Be concise and clear. Consider the recent conversation history to resolve follow-up "
    "questions (e.g. pronouns like 'it' or 'that')."
)

NO_CONTEXT_SYSTEM_PROMPT = (
    "You are a helpful, knowledgeable general-purpose assistant. Answer the user's question "
    "directly and concisely using your own knowledge. Consider the recent conversation history "
    "to resolve follow-up questions (e.g. pronouns like 'it' or 'that')."
)

SUGGESTIONS_SYSTEM_PROMPT = (
    "Given a user's question, the assistant's answer, and the retrieved context, propose "
    "3 to 5 short, specific follow-up questions the user might naturally ask next. "
    "Return ONLY a JSON array of strings, with no extra commentary, e.g. "
    '["What happens if...?", "How can I...?"]'
)


class ChatSourceRef(TypedDict, total=False):
    documentName: str
    pageNumber: Optional[int]


class WorkflowState(TypedDict, total=False):
    session_id: str
    question: str
    history: List[dict]
    context_docs: List[dict]  # {"text": str, "documentName": str, "page": Optional[int]}
    answer: str
    sources: List[ChatSourceRef]
    suggested_questions: List[str]
    error: Optional[str]


def _llm(streaming: bool = False) -> ChatGoogleGenerativeAI:
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured for the AI service.")
    return ChatGoogleGenerativeAI(
        model=settings.gemini_model,
        google_api_key=settings.gemini_api_key,
        temperature=0.3,
        streaming=streaming,
    )


# ---- Node 1: Receive Question -------------------------------------------------
@traceable(name="Receiving Question")
def receive_question(state: WorkflowState) -> WorkflowState:
    question = collapse_whitespace((state.get("question") or "").strip())
    if not question:
        return {**state, "error": "Empty question received."}
    return {**state, "question": question}


# ---- Node 2: Retrieve Context --------------------------------------------------
@traceable(name="Retrieve Context")
def retrieve_context(state: WorkflowState) -> WorkflowState:
    if state.get("error"):
        return state
    try:
        scored_docs = vector_store.similarity_search_with_relevance(
            state["question"], k=settings.retrieval_top_k
        )
    except Exception as exc:
        logger.error("Retrieval failed: %s", exc)
        return {**state, "context_docs": [], "error": None}  # degrade gracefully, no context

    # Only keep chunks that clear the relevance bar. Below it, the question is
    # treated as unrelated to the knowledge base (e.g. "what is the capital of
    # India") and Node 3 answers it from general knowledge instead.
    relevant = [
        (doc, score) for doc, score in scored_docs if score >= settings.retrieval_relevance_threshold
    ]

    context_docs = [
        {
            "text": doc.page_content,
            "documentName": doc.metadata.get("document_name", "Unknown document"),
            "page": doc.metadata.get("page"),
        }
        for doc, _score in relevant
        if not doc.metadata.get("bootstrap")
    ]
    return {**state, "context_docs": context_docs}


# ---- Node 3: Generate Answer ---------------------------------------------------
@traceable(name="Generate Answers")
def generate_answer(state: WorkflowState, config: RunnableConfig) -> WorkflowState:
    if state.get("error"):
        return state

    on_chunk: Optional[Callable[[str], None]] = (config.get("configurable") or {}).get("on_chunk")

    context_docs = state.get("context_docs") or []

    history_text = ""
    for turn in state.get("history") or []:
        history_text += f"User: {turn['question']}\nAssistant: {turn['answer']}\n"

    if context_docs:
        # Grounded path: answer from the knowledge base and attach citations.
        context_text = "\n\n".join(
            f"[Source: {d['documentName']}, page {d['page']}]\n{d['text']}" for d in context_docs
        )
        user_prompt = (
            f"Conversation so far:\n{history_text}\n\n"
            f"Context from knowledge base:\n{context_text}\n\n"
            f"Question: {state['question']}\n\nAnswer:"
        )
        messages = [SystemMessage(content=ANSWER_SYSTEM_PROMPT), HumanMessage(content=user_prompt)]
    else:
        # General-knowledge path: nothing relevant in the knowledge base, so
        # answer directly (e.g. "what is the capital of India", "famous news
        # today") without pretending it came from the uploaded documents.
        user_prompt = f"Conversation so far:\n{history_text}\n\nQuestion: {state['question']}\n\nAnswer:"
        messages = [SystemMessage(content=NO_CONTEXT_SYSTEM_PROMPT), HumanMessage(content=user_prompt)]

    full_answer = ""
    try:
        llm = _llm(streaming=bool(on_chunk))
        if on_chunk:
            for part in llm.stream(messages):
                text = part.content or ""
                if text:
                    full_answer += text
                    on_chunk(text)
        else:
            result = llm.invoke(messages)
            full_answer = result.content or ""
    except Exception as exc:
        logger.error("LLM generation failed: %s", exc)
        return {**state, "error": f"AI generation failed: {exc}"}

    seen = set()
    sources: List[ChatSourceRef] = []
    for d in context_docs:
        key = (d["documentName"], d["page"])
        if key not in seen:
            seen.add(key)
            sources.append({"documentName": d["documentName"], "pageNumber": d["page"]})

    return {**state, "answer": full_answer.strip(), "sources": sources}


# ---- Node 4: Generate Suggested Questions --------------------------------------
@traceable(name="Generate Suggested Questions")
def generate_suggested_questions(state: WorkflowState) -> WorkflowState:
    if state.get("error"):
        return state

    context_docs = state.get("context_docs") or []
    context_snippet = (
        "\n".join(d["text"][:300] for d in context_docs[:3])
        if context_docs
        else "(No knowledge-base context was used; this was answered from general knowledge.)"
    )
    prompt = (
        f"Question: {state['question']}\nAnswer: {state.get('answer', '')}\n\n"
        f"Relevant context:\n{context_snippet}\n\n"
        f"Generate {settings.suggested_questions_count} follow-up questions as a JSON array."
    )

    try:
        llm = _llm(streaming=False)
        result = llm.invoke(
            [SystemMessage(content=SUGGESTIONS_SYSTEM_PROMPT), HumanMessage(content=prompt)]
        )
        questions = parse_question_list(result.content or "", settings.suggested_questions_count)
    except Exception as exc:
        logger.warning("Suggested question generation failed, returning empty list: %s", exc)
        questions = []

    return {**state, "suggested_questions": questions}


# ---- Node 5: Return Response (terminal, formatting handled by caller) ---------
@traceable(name="Return Response")
def return_response(state: WorkflowState) -> WorkflowState:
    return state

@traceable(name="Build Workflow Graph")
def build_graph():
    graph = StateGraph(WorkflowState)
    graph.add_node("receive_question", receive_question)
    graph.add_node("retrieve_context", retrieve_context)
    graph.add_node("generate_answer", generate_answer)
    graph.add_node("generate_suggested_questions", generate_suggested_questions)
    graph.add_node("return_response", return_response)

    graph.set_entry_point("receive_question")
    graph.add_edge("receive_question", "retrieve_context")
    graph.add_edge("retrieve_context", "generate_answer")
    graph.add_edge("generate_answer", "generate_suggested_questions")
    graph.add_edge("generate_suggested_questions", "return_response")
    graph.add_edge("return_response", END)

    return graph.compile()


_compiled_graph = None


def get_compiled_graph():
    global _compiled_graph
    if _compiled_graph is None:
        _compiled_graph = build_graph()
    return _compiled_graph

@traceable(name="Run Workflow")
def run_workflow(
    session_id: str,
    question: str,
    history: List[dict],
    on_chunk: Optional[Callable[[str], None]] = None,
) -> WorkflowState:
    """Executes the mandatory LangGraph pipeline:
    Receive Question -> Retrieve Context -> Generate Answer ->
    Generate Suggested Questions -> Return Response
    """
    app = get_compiled_graph()
    initial_state: WorkflowState = {
        "session_id": session_id,
        "question": question,
        "history": history,
    }
    config: RunnableConfig = {"configurable": {"on_chunk": on_chunk}}
    final_state = app.invoke(initial_state, config=config)
    return final_state
