"""M3 copy check: find pairs of submissions whose answers are suspiciously similar.

Fingerprints are chosen by winnowing (Schleimer, Wilkerson & Aiken, SIGMOD 2003, the method
behind MOSS) over the engine's transcription of each answer, compared question by question.
Text that comes from the question itself or the key points, or that most of the class wrote,
is not counted. The result is evidence for the teacher, never an automatic penalty.
"""
from __future__ import annotations

import hashlib
import re
from collections import Counter
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from itertools import combinations

K = 10  # characters per k-gram (whitespace removed): about two words
W = 6  # winnowing window: any shared run of K + W - 1 = 15 characters is always caught
MIN_FINGERPRINTS = 6  # shorter answers are too short to call either way
HIGH, MEDIUM = 0.7, 0.4
MIN_PASSAGE_WORDS = 6  # shortest run worth quoting
# A question only counts when the answers share an unbroken run of this many words. Short 2-mark
# answers have few fingerprints, so a couple of stock phrases ("supervised learning is a type of
# machine learning") would otherwise look like a high percentage (seen on real scripts).
MIN_RUN_WORDS = 12  # real scripts: stock phrases were 8-9 words, the suspicious Q22 pair 14+


def words(text: str) -> list[str]:
    return re.sub(r"[^0-9a-z]+", " ", text.lower()).split()


def fingerprints(text: str, k: int = K, w: int = W) -> set[int]:
    s = "".join(words(text))
    if len(s) < k:
        return set()
    hashes = [int.from_bytes(hashlib.blake2b(s[i:i + k].encode(), digest_size=8).digest(), "big")
              for i in range(len(s) - k + 1)]
    if len(hashes) <= w:
        return {min(hashes)}
    picked = set()
    for i in range(len(hashes) - w + 1):
        window = hashes[i:i + w]
        low = min(window)
        picked.add(low)
    return picked


def longest_run(a: str, b: str) -> int:
    wa, wb = words(a), words(b)
    m = SequenceMatcher(None, wa, wb, autojunk=False).find_longest_match(0, len(wa), 0, len(wb))
    return m.size


def passages(a: str, b: str, limit: int = 3) -> list[str]:
    """Longest runs of identical words, longest first: what the teacher should look at."""
    wa, wb = words(a), words(b)
    blocks = SequenceMatcher(None, wa, wb, autojunk=False).get_matching_blocks()
    runs = sorted((m for m in blocks if m.size >= MIN_PASSAGE_WORDS), key=lambda m: -m.size)
    return [" ".join(wa[m.a:m.a + m.size]) for m in runs[:limit]]


@dataclass
class Answer:
    submission_id: str
    question_id: str
    text: str


@dataclass
class QuestionMatch:
    question_id: str
    score: float
    passages: list[str]


@dataclass
class Pair:
    a: str
    b: str
    score: float = 0.0
    identical_file: bool = False
    questions: list[QuestionMatch] = field(default_factory=list)

    @property
    def level(self) -> str:
        # One matching answer is a reason to look; matching answers to several questions is not chance.
        strong = sum(1 for q in self.questions if q.score >= HIGH)
        return "high" if self.identical_file or strong >= 2 else "medium"


def compare(answers: list[Answer], shared_text: dict[str, str], file_hashes: dict[str, str]) -> list[Pair]:
    """Similar pairs, most similar first. `shared_text` maps question id -> question text and key
    points (not counted); `file_hashes` maps submission id -> SHA-256 of the uploaded file."""
    pairs: dict[tuple[str, str], Pair] = {}

    def pair(x: str, y: str) -> Pair:
        key = (x, y) if x < y else (y, x)
        return pairs.setdefault(key, Pair(*key))

    by_hash: dict[str, list[str]] = {}
    for sid, h in file_hashes.items():
        by_hash.setdefault(h, []).append(sid)
    for same in by_hash.values():
        for x, y in combinations(sorted(same), 2):
            p = pair(x, y)
            p.identical_file, p.score = True, 1.0

    by_question: dict[str, list[Answer]] = {}
    for ans in answers:
        by_question.setdefault(ans.question_id, []).append(ans)
    for qid, group in by_question.items():
        prints = {a.submission_id: fingerprints(a.text) for a in group}
        common = fingerprints(shared_text.get(qid, ""))
        if len(group) >= 4:  # phrasing most of the class used is not evidence of copying
            counts = Counter(f for fs in prints.values() for f in fs)
            common |= {f for f, c in counts.items() if c > len(group) / 2}
        texts = {a.submission_id: a.text for a in group}
        for x, y in combinations(sorted(prints), 2):
            fx, fy = prints[x] - common, prints[y] - common
            if min(len(fx), len(fy)) < MIN_FINGERPRINTS:
                continue
            score = len(fx & fy) / min(len(fx), len(fy))  # containment: catches a copy padded out
            if score < MEDIUM or longest_run(texts[x], texts[y]) < MIN_RUN_WORDS:
                continue
            p = pair(x, y)
            a_text, b_text = (texts[x], texts[y]) if x == p.a else (texts[y], texts[x])
            p.questions.append(QuestionMatch(qid, round(score, 2), passages(a_text, b_text)))
            p.score = max(p.score, round(score, 2))

    return sorted(pairs.values(), key=lambda p: (-p.score, p.a, p.b))
