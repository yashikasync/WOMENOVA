# Womenova approved requirement updates

[Final PRD](Womenova_Final_PRD.md) and [Master Implementation Prompt](Womenova_Codex_Master_Prompt.md) are preserved as supplied. The updates below take precedence where they change those documents. The audit and implementation status record the difference between approved scope and verified behavior.

## Browser-only scope

- Build one responsive, mobile-first website with all three dashboards and the 31 approved features. Use device-appropriate navigation, forms, tables, charts, product cards and dashboards, with touch-friendly controls, legible text, fast loading and no unintended horizontal scrolling.
- Use one API-based backend and shared database across devices. Retain browser-based Hindi and English voice assistance and basic offline drafts wherever supported. No separate Android or iOS app, APK, or installable PWA.
- A public HTTPS demo with Buyer, SHG Leader and SHG Member credentials remains the intended end state. Judges must be able to use it in a browser. The release remains gated on verification and the owner's approval described below.

## Implementation audit and local review

- Review all 31 features and their visible controls, backend connections, persistence, role permissions, tenant isolation, and responsiveness. Exercise individual onboarding, membership requests, the buyer-to-payout flow, Hindi and English, voice and offline drafts. Preserve and rerun relevant tests and record any remaining gaps. Fix incomplete workflows where possible and hold public deployment until the platform is ready.
- Preserve the existing project, database and successful test evidence. Use clearly labeled local AI and payment adapters during owner review. Keep Gemini, Razorpay, webhook configuration, Render and public deployment paused until the owner explicitly approves resuming them.

## Mandatory product corrections

The owner supplied detailed corrections after personally reviewing the prototype. They require the exact Womenova brand, three role entrances, buyer-only Marketplace, a single SHG Member workspace before and after approval, production-style navigation for each role, and verification in the owner's actual browser preview. [Original correction list](Mandatory_Product_Corrections.md) · [Verified changes and gaps](../PRODUCT_CORRECTIONS.md)

## Backup and next phase

Back up the existing project to the owner's private GitHub repository on `main` after checking every file and the history for credentials. Include complete development progress, including incomplete features and the requirement documents. Exclude credentials, environment files, private database contents, generated dependencies, builds, caches and transient files. After the backup is verified, wait for the owner's approval before modular development.
