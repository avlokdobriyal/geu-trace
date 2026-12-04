"""Identities.

Students: the phone logs into the ERP with the student's own credentials, reads their profile, and
registers that identity here (POST /auth/student). The ERP password and session never reach this
server. Phase-I limitation, stated openly: the server trusts the identity the app reports, because
verifying it would mean sending the ERP session here. Phase II needs an attestation step.

Teachers: demo accounts until faculty ERP login is mapped. Requests can still send `X-User-Id`
with a demo id (tests and offline demos).
"""

from geu_contracts.platform import Identity, Role, Section

# Programme strings match what the ERP returns (StudentInfo.Branch), so targeting lines up.
CSE7_C1 = Section(programme="B.Tech (CSE)", semester=7, section="C1")
CSE7_C2 = Section(programme="B.Tech (CSE)", semester=7, section="C2")

DEMO_USERS: dict[str, Identity] = {
    u.user_id: u for u in [
        Identity(user_id="fac-demo", name="Demo Faculty", role=Role.FACULTY, sections=[CSE7_C1, CSE7_C2]),
        Identity(user_id="stu-c1", name="Demo Student C1", role=Role.STUDENT, sections=[CSE7_C1]),
        Identity(user_id="stu-c1b", name="Demo Student C1 (2)", role=Role.STUDENT, sections=[CSE7_C1]),
        Identity(user_id="stu-c2", name="Demo Student C2", role=Role.STUDENT, sections=[CSE7_C2]),
        # Demo class for real handwritten scripts from a public dataset (scripts/seed_demo.py).
        # Plain sample names on purpose: no invented real-sounding identities.
        *[Identity(user_id=f"sample-{n:02d}", name=f"Sample student {n:02d}", role=Role.STUDENT, sections=[CSE7_C1])
          for n in range(1, 13)],
    ]
}
