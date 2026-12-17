WOMENOVA — Mandatory Product Corrections

I have personally reviewed the current website, and I am dissatisfied with its presentation and basic functionality.

You have built parts of the interface like a hackathon demonstration portal instead of a genuine, professional, consumer-facing website.

WOMENOVA should be a real product that we demonstrate during a hackathon, not a website that looks like it was created only for a hackathon.

Review the original PRD, Master Prompt and all subsequent approved requirements. Apply the following corrections as mandatory overrides.

1. Pause External Integrations and Deployment

For now, stop working on:

- Gemini API credential configuration.
- Razorpay credential configuration.
- Webhook configuration.
- Render deployment.
- Public deployment.

Use clearly identified local adapters wherever necessary. Focus entirely on correcting the website design, basic functionality and user experience.

2. Correct the Brand Identity

- The official product name is Womenova.
- Remove the full stop after Womenova everywhere, including the logo, navigation, page titles and footer.
- Replace the generic stacked-layer icon with a meaningful, distinctive and professional brand logo.
- Retain the approved Lavender, Deep Plum and Midnight Indigo color palette.
- Make the interface genuinely premium, modern, aesthetic and visually engaging.
- Avoid generic AI-generated SaaS layouts and unnecessary decorative components.
- Maintain consistent typography, spacing, alignment, icons and visual hierarchy.

3. Redesign the Starting Website

Create a polished, professional welcome or landing page that introduces Womenova and provides clear entry points for its three user roles.

Remove the following from the public landing page and authentication interface:

- Research navigation.
- How It Works navigation.
- Marketplace navigation before login.
- Open Demo Access buttons.
- Try the Demo panels.
- Explore All Three Workspaces sections.
- Publicly displayed demo account selectors.
- Hackathon-specific content.
- Technical implementation explanations.
- Unnecessary navigation items and promotional sections.

Move the actual marketplace into the authenticated buyer experience.

Preserve research documentation and test credentials separately for our team and judges. Do not display them as ordinary website functionality.

Keep necessary simulation notices in test payment and AI workflows so that fictional transactions are not mistaken for real ones.

4. Exactly Three User Roles

The platform must have exactly three user-facing roles:

1. Buyer
2. SHG Leader
3. SHG Member

Do not create a separate Unaffiliated Member dashboard, role or login option.

Unaffiliated membership must be an internal membership status within the existing SHG Member role.

5. Correct SHG Member Onboarding

A new woman must be able to register as an SHG Member even if she does not currently belong to an SHG.

After registration, the same Member workspace must support two situations:

- Existing member: enter an SHG joining code and request approval.
- New member: discover SHGs, view their details and send joining requests.

The SHG Leader must receive the request and be able to approve or reject it.

Before approval, restrict access to private SHG records, work assignments and group finances.

After approval, unlock the relevant sections of the same Member dashboard.

Do not create a fourth dashboard.

6. Fix Authentication Immediately

During my manual testing, signing in displayed the following error:

"Request origin or format denied."

Investigate and fix the actual root cause.

Test authentication through the exact browser preview I am using, not merely through automated tests running in another environment.

Verify:

- Buyer registration and login.
- SHG Leader registration and login.
- SHG Member registration and login.
- Registration without existing SHG membership.
- Correct dashboard redirection.
- Logout.
- Session persistence.
- Role-based permissions.
- Membership-based access restrictions.

Do not disable security mechanisms merely to bypass the error.

7. Make Each Dashboard a Genuine Product Interface

Buyer

Create a professional marketplace experience after login, including product discovery, search, filters, SHG details, AI-assisted discovery, bulk order requests, quotations, payments and order tracking.

SHG Leader

Create an organized business operations dashboard with members, joining requests, products, inventory, incoming orders, Digital Twin, Promise Engine, work allocation, production management, quality inspection, pricing, payouts and AI operations assistance.

SHG Member

Create a simple, accessible and mobile-friendly interface with work invitations, assigned tasks, progress updates, availability, skills, earnings, membership requests and Hindi-English voice assistance.

Every dashboard must have clear, meaningful and role-specific navigation.

8. Preserve All Approved Functional Requirements

Do not remove approved functionality while redesigning the interface.

Preserve all 31 functional features and the finalized business rules, including:

- Multiple independent SHGs.
- One SHG per order.
- New member discovery and membership approval.
- SHG Digital Twin.
- Promise Engine.
- Consent-based fair work allocation.
- Production Guardian.
- Raw material and inventory management.
- What-If Simulator.
- AI Operations Agent.
- Batch Traceability.
- Human-led quality inspection.
- AI Performance and Defect Intelligence.
- Underpricing prevention.
- Working capital feasibility.
- Full prepaid or raw-material-based advance payments.
- Remaining payment before dispatch.
- 2% buyer service fee.
- 3% SHG commission.
- Invisible Labour Tracker.
- Group-approved payouts.
- Member earnings.
- Trust Ledger.
- Hindi-English localization.
- Voice assistance.
- Basic browser-based offline drafts.

No separate admin dashboard, mobile app, APK or installable PWA.

9. Fix Actual Functionality, Not Just Appearance

Every visible button, form, navigation item and action must perform its intended function.

Verify that actions are connected to backend APIs and persistent database records.

Test the complete interaction between Buyer, SHG Leader and SHG Member using separate browser sessions.

Do not mark features complete merely because their UI exists.

Do not hide broken features to make the website appear complete.

10. Responsive Design

Build one responsive website that works properly on mobile phones, tablets, laptops and desktops.

Ensure proper navigation, readable text, accessible controls, responsive tables and forms, and no unwanted horizontal scrolling.

11. Deliverable for This Task

Correct and improve the existing project rather than rebuilding it unnecessarily.

Once the corrections are complete:

- Start the existing backend and frontend.
- Open the revised website in the interactive browser preview.
- Provide test login credentials separately in the chat, not on the public website.
- Demonstrate that all three dashboards can be accessed.
- Provide a clear report of fixed issues and remaining functionality gaps.

I want to personally interact with and review the corrected website.

Do not proceed with external API configuration or public deployment until I explicitly approve the website.

Start implementing these corrections now. Do not merely provide another plan.