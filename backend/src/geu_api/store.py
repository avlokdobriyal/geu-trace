"""In-memory store standing in for PostgreSQL until the schema is designed.

Demo identities are seeded here. In the real system an Identity is built from the user's own ERP
login on their device; the server never sees the ERP password or session cookie.
"""

from dataclasses import dataclass, field

from geu_contracts.platform import (
    Assignment,
    Identity,
    Override,
    QuestionGradeRecord,
    Role,
    Section,
    Submission,
)

CSE7_C1 = Section(programme="BTech-CSE", semester=7, section="C1")
CSE7_C2 = Section(programme="BTech-CSE", semester=7, section="C2")

DEMO_USERS = {
    "fac-demo": Identity(user_id="fac-demo", name="Demo Faculty", role=Role.FACULTY,
                         sections=[CSE7_C1, CSE7_C2]),
    "stu-c1": Identity(user_id="stu-c1", name="Demo Student C1", role=Role.STUDENT, sections=[CSE7_C1]),
    "stu-c2": Identity(user_id="stu-c2", name="Demo Student C2", role=Role.STUDENT, sections=[CSE7_C2]),
}


@dataclass
class Store:
    users: dict[str, Identity] = field(default_factory=lambda: dict(DEMO_USERS))
    assignments: dict[str, Assignment] = field(default_factory=dict)
    submissions: dict[str, Submission] = field(default_factory=dict)
    grades: list[QuestionGradeRecord] = field(default_factory=list)
    overrides: list[Override] = field(default_factory=list)


store = Store()
