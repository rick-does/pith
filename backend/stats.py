from __future__ import annotations
import re
from pathlib import Path
import textstat
from .utils import parse_frontmatter


def compute_stats(file_path: Path) -> dict:
    raw = file_path.read_text(encoding="utf-8")
    _, body = parse_frontmatter(raw)
    plain = _strip_markdown(body)

    return {
        "word_count": textstat.lexicon_count(plain, removepunct=True),
        "sentence_count": textstat.sentence_count(plain),
        "paragraph_count": _count_paragraphs(plain),
        "avg_sentence_length": round(textstat.avg_sentence_length(plain), 1),
    }


def _count_paragraphs(text: str) -> int:
    return len([p for p in text.split("\n\n") if p.strip()])


def _strip_markdown(text: str) -> str:
    text = re.sub(r"```[\s\S]*?```", "", text)
    text = re.sub(r"`[^`]+`", "", text)
    text = re.sub(r"^[|\s].*\|.*$", "", text, flags=re.MULTILINE)
    text = re.sub(r"^#{1,6}\s+.*$", "", text, flags=re.MULTILINE)
    text = re.sub(r"\[([^\]]+)\]\([^\)]+\)", r"\1", text)
    text = re.sub(r"!\[[^\]]*\]\([^\)]+\)", "", text)
    text = re.sub(r"\*{1,3}([^\*]+)\*{1,3}", r"\1", text)
    text = re.sub(r"_{1,3}([^_]+)_{1,3}", r"\1", text)
    text = re.sub(r"^[-*_]{3,}\s*$", "", text, flags=re.MULTILINE)
    text = re.sub(r"^>\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"^[-*+]\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\d+\.\s+", "", text, flags=re.MULTILINE)
    return text.strip()
