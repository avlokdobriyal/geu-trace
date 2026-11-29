"""Demo identities until the app's ERP login is wired in (Day 3).

Requests send `X-User-Id`. In the real flow a student's identity comes from their own ERP login on
the phone; the server never sees the ERP password or session cookie.
"""

from geu_contracts.platform import Identity, Role, Section

CSE7_C1 = Section(programme="BTech-CSE", semester=7, section="C1")
CSE7_C2 = Section(programme="BTech-CSE", semester=7, section="C2")

DEMO_USERS: dict[str, Identity] = {
    u.user_id: u for u in [
        Identity(user_id="fac-demo", name="Demo Faculty", role=Role.FACULTY, sections=[CSE7_C1, CSE7_C2]),
        Identity(user_id="stu-c1", name="Demo Student C1", role=Role.STUDENT, sections=[CSE7_C1]),
        Identity(user_id="stu-c1b", name="Demo Student C1 (2)", role=Role.STUDENT, sections=[CSE7_C1]),
        Identity(user_id="stu-c2", name="Demo Student C2", role=Role.STUDENT, sections=[CSE7_C2]),
    ]
}
