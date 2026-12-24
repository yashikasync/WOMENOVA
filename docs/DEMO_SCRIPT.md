# Demo walkthrough

Start the site as described in the [README](../README.md) and sign in with the accounts listed there. To show two roles side by side, use a second browser or a private window, because each browser keeps one sign-in. Everything uses the same records, so a change in one window appears in the other within a few seconds.

Payments, transfers and courier numbers in this demo are simulated and labelled.

## A short tour (about 5 minutes)

1. **Leader** (`leader@womenova.demo`). The Overview lists what needs attention: a new request, a blocked sewing machine and units to check. Open **Digital Twin** to see people, equipment, stock and money in one place.
2. **Leader.** Open the order for 120 jute conference bags. Work is under way in three stages, and one member has reported a problem.
3. **Member** (`member@womenova.demo`). Open the order for 80 jute conference bags and approve or question the payout. **Earnings** shows how each rupee was calculated.
4. **Buyer** (`buyer@womenova.demo`). A candle order has a quote waiting for an answer. **Payments** has the receipts.
5. Switch any screen to Hindi with the button at the top.

## One order from request to payout

This uses the open request for 500 jute totes.

1. **Leader.** Open the request for 500 totes. The **Promise Engine** shows whether the date can be met and what stands in the way.
2. Under **Smart pricing and quote**, enter ₹40,000 and choose **Calculate**. The price does not cover the costs, so the page warns you. Enter ₹50,000 instead. The buyer fee is ₹1,000, the SHG commission is ₹1,500 and the buyer pays ₹51,000.
3. Choose **Send all recommended invitations**. Each suggestion says why that person was chosen.
4. **Members.** Sign in as each invited member and accept, or offer to do fewer units. If someone offers less, the leader invites another person for the rest.
5. **Leader.** Choose **Send quote to buyer**.
6. **Buyer.** Accept the quote with "Pay for raw material first" and pay the ₹20,000 advance. The checkout can also test a declined payment.
7. **Leader.** Under **Raw material for this order**, issue the material.
8. **Members.** Record finished units, by typing or by voice in Hindi or English. You confirm the numbers before they are saved.
9. **Leader.** Check each batch by hand and mark units as accepted, rework or rejected. The member sends corrected units again. Then collect all 500 accepted units.
10. **Buyer.** Pay the ₹31,000 balance. Dispatch stays closed until this is done.
11. **Leader.** Record the courier and tracking number. **Buyer:** confirm delivery.
12. **Leader.** Under **Money and payout**, publish the payout. It needs a majority, including the leader and at least one other member. Then settle it. The transfer is simulated.
13. **Member.** Open **Earnings** and use **Read aloud**.

## Joining a group

Sign in as `applicant@womenova.demo`. **Home** shows photo cards of the groups, with the best matches first. **Find a group** has the join code form and the location, category and skill filters. Apply from either page, and both show **Application pending**. Approve the request as that group's leader. The applicant then sees **Joined** and can receive work.

The full path, from registration to payout, is also an automated browser test in `e2e/audit-workflow.spec.ts`.
