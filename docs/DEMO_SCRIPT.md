# Demo walkthrough

Use separate browser profiles or contexts for Buyer, SHG Leader and SHG Member. Find the test credentials in the [team README](../README.md). Each role uses the same backend. A member who has yet to join a group uses the SHG Member sign-in.

1. On phone, sign in as Buyer. Browse the marketplace or search the assistant for 500 jute totes. The pre-existing 500-unit request also appears under My orders.
2. As Gulmohar leader, open the request and review the Promise Engine. Try a ₹40,000 quote in costing. The pricing engine flags it below break-even. At ₹50,000 base the buyer fee is ₹1,000, SHG fee ₹1,500, buyer total ₹51,000 and expected SHG surplus ₹8,500.
3. Send recommended work invitations. Meera uses `member@womenova.demo`. The nine other fictional workers use `gul-member-2@womenova.demo` through `gul-member-10@womenova.demo`. All use the same demo password. Accept each assigned invitation or use a counteroffer and replan.
4. Send the final quote. As Buyer, accept the ₹20,000 material-only advance and use the labeled test checkout. A successful capture starts accepted work. As leader, issue 500 material kits. As member, record progress or use Hindi text/voice and confirm the exact progress change.
5. Physically inspect recorded units in the workflow. Mark two for a sample defect, ask the assigned member to submit the completed rework, reinspect, and consolidate the exact 500 accepted units. As Buyer, pay the ₹31,000 balance. As leader, record an external demo courier reference. As Buyer, confirm delivery.
6. As leader, record and verify ₹3,000 in actual coordination and packing contributions, then publish a payout proposal. The approval threshold for the seeded 11 voters is six, including Kavita and at least one non-leader. After recorded consent, settle the simulated payout. As Member, inspect the calculation and use read-aloud.
7. As the unaffiliated member, discover an open group and submit a membership request. In the leader’s workspace approve it, then refresh or sign in again as the applicant to verify access. The new member can receive assignments only after membership approval and work consent.

The API tests automate the 500-unit path, including rework, idempotent progress, dispatch gates and group approval. A second test exercises full prepayment and an agreed test refund.
