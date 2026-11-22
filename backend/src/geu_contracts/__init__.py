"""Shared API contracts for GEU Trace — the three seams between team members.

1. apps -> engine (Avlok):   engine.GradeRequest -> engine.GradeResult
   apps -> RAG (Priyanshi):  rag.AgentQuery -> rag.AgentAnswer, rag.GenerateQuestionsRequest, ...
2. engine writes marks + weak topics (platform.QuestionGradeRecord); agent + analytics read them
3. everyone sits on the backbone (Yug): platform.Identity, platform.Assignment, ...

Change these only by team agreement: every service and both apps depend on them.
"""
