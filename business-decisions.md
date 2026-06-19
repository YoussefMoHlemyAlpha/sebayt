# SEBAYT — Business Decisions Log

> Product/UX review of the SEBAYT LMS builder, conducted feature-by-feature. Each decision records **Decision / Reason / Alternatives Considered / Impact**, plus flagged schema and requirement tensions. The Executive Summary, cross-cutting flags, and prioritized build backlog are at the end of this document.
>
> **Status:** 49 decisions across 11 features. No code was changed during the review — this is the agreed business-rule baseline that should drive implementation.

## Review session: Feature 1 — Student Storefront Buying Flow

**Goal:** Let a tenant's students discover, pay for, and gain access to content (auto-enroll).
**Users:** Student (buyer), Admin (configures plans/prices/coupons), system (charge + access grant).
**Current state:** Backend checkout pipeline exists (`checkoutService`, `studentCommerceService`); storefront has NO course-detail / cart / checkout / payment UI. Payment is simulated (Mock only). Cart is client-supplied (no server cart entity).
**Entities:** `monetizationPlan`, `coupon`, `enrollment`, `studentTransaction`, `clientPaymentGateway`, `student`, `bundle`, `category`.

---

### Decision 1 — Commerce is a per-tenant capability (toggle)

**Decision:** E-commerce buying is a per-tenant capability. Each LMS can run as a public storefront (prices + cart + checkout) OR as a private/manual-enroll-only LMS (no prices, no cart, no buy buttons; students arrive via admin manual enrollment). Driven by an LMS-level setting (e.g. `commerceEnabled`).

**Reason:** The schema already models `MANUAL_ONLY` plans and admin manual enrollment, signalling closed corporate/university tenants that never sell. Forcing a public buy path on them would expose a private catalog and pricing.

**Alternatives considered:**
- *Always-on commerce* — every storefront shows buying; rejected (wrong for closed tenants, leaks private catalogs).
- *Hybrid per-asset* — commerce decided per-course by plan type; deferred (still useful as a secondary rule, but a tenant-level switch is the primary gate).

**Impact:**
- *UX:* Storefront must conditionally render pricing, cart, buy buttons, and possibly gate the whole site behind login for private tenants.
- *Backend:* Needs an LMS-level `commerceEnabled` flag (lives in `lmsConfiguration` / `Meta_Data`); student-facing catalog + checkout routes must respect it.
- *Future:* Leaves room for the hybrid per-asset rule (a course with only MANUAL_ONLY plan hides its buy button) layered on top.

---

### Decision 2 — Register (and log in) before checkout

**Decision:** Browsing the catalog is public, but checkout requires a logged-in student. Clicking Buy routes a guest through the full dynamic registration / login first; enrollment is always tied to a real student record.

**Reason:** Enrollment and transactions need a concrete `student._id` + `lmsId`. Guest checkout creates orphan purchases and a messy "claim account / match email" flow. Cleanest data integrity; admins keep full control of required registration fields up front.

**Alternatives considered:**
- *Guest checkout, account after* — best conversion but risks paid-but-unregistered users and email-matching complexity. Rejected.
- *Minimal signup, defer custom fields* — splits account from full profile; rejected for now (adds "which fields block what" rules), but could revisit if conversion data demands it.

**Impact:**
- *UX:* Buy button on a course detail for a guest → redirect to signup/login with return-to-cart. Must preserve intended item across the auth detour (store pending item, resume after login).
- *Backend:* Checkout already requires student auth — consistent. No guest-order entity needed.
- *Future:* If conversion suffers, the "minimal signup + deferred fields" model can be layered without breaking data (account already exists).

### Decision 3 — Server-persisted cart + express "Buy now"

**Decision:** Cart is persisted server-side per student (survives device/session change). Storefront offers both "Add to cart" (multi-item) and a one-click "Buy now" express path (single item → checkout, skipping the cart). Cart icon with item count in the storefront header.

**Reason:** Familiar Udemy/Shopify-style behavior; satisfies FR-18's unified multi-item single-transaction requirement; server persistence avoids losing a cart across devices/logout and supports abandoned-cart features later.

**Alternatives considered:**
- *Client (localStorage) cart* — matches today's client-supplied items array, no new entity, but lost across devices; rejected for a "Shopify-for-LMS" product where cart durability matters.
- *Buy-now only (no cart)* — violates FR-18; rejected.

**Impact:**
- *UX:* New screens — cart page, mini-cart, checkout. Header gains cart state. Buy-now bypasses cart.
- *Backend:* **Needs a new `cart` collection (per `LMS_ID` + `Student_ID`, line items referencing monetization plans).**
- *⚠️ SCHEMA FLAG:* A server cart is **not in `db_design`** (north-star schema). This is a deliberate addition (precedent: `courseProgress`). Must be surfaced and the cart kept as a thin, derived-at-checkout structure (prices always re-resolved server-side, never trusted from the cart row).
- *Future:* Enables saved-for-later, abandoned-cart email, cart-level promos.

**Open sub-questions to revisit:** merge-on-login rule (anonymous localStorage cart → server cart after auth), stale-price handling when a plan changes while in cart, item removed/unpublished while in cart.

### Decision 4 — Free content uses instant "Enroll for free" (no checkout)

**Decision:** Free items (price 0) show an "Enroll for free" button that grants access immediately — bypassing cart, checkout, and the gateway. Still requires login (Decision 2). Creates an enrollment and a $0 transaction record (for analytics/consistency).

**Reason:** Free courses are a standard lead-magnet/funnel; forcing them through a $0 checkout adds pointless friction and an awkward "payment of nothing."

**Alternatives considered:**
- *Free flows through checkout* — one consistent flow but more clicks and an odd $0 charge; rejected.
- *No free content* — loses the free-course growth tactic; rejected.

**Impact:**
- *UX:* Buy area is state-aware — priced items show price + buy; free items show "Enroll for free."
- *Backend:* A free-enroll path that creates an enrollment (+ $0 `studentTransaction`) without invoking the gateway adapter. Apply the same access-policy resolution (lifetime / X-days / fixed-date) as paid.
- *Edge:* Define behavior if a free item is also in a paid bundle, and whether free items respect coupons (N/A) and re-enroll rules (Decision 5).

### Decision 5 — Smart, state-aware buy button (no double-pay for active access)

**Decision:** The buy area resolves the student's access state per item and adapts:
- **Active direct access** → "Go to course" (buy hidden; blocked from re-adding to cart).
- **Expired access** → "Renew / Buy again".
- **Covered via Bundle / Category / Platform** → "Included in your plan → Go to course" (no charge).
- **Already in cart** → "In cart".
- **No access** → price + "Add to cart" / "Buy now" (or "Enroll for free").

Never allow a student to pay again for content they already have active access to.

**Reason:** Prevents accidental double-payment (top refund/support driver), and surfaces the value of bundle/category/platform plans ("already included"). Correctness over simplicity.

**Alternatives considered:**
- *Always allow re-buy* — simplest UI but invites double charges + needs an expiry-stacking rule; rejected.
- *Block if any access exists* — kills the renewal path for expiring access (conflicts with FR-16 intent); rejected.

**Impact:**
- *UX:* Course detail + catalog cards + cart must all render the resolved state, not a static price.
- *Backend:* Reuse `courseAccessService.canAccessCourse` / `listAccessibleCourses` to resolve state, and expose a "buy eligibility" result the storefront can render. Checkout must re-validate eligibility server-side (a student could craft a request for an item they already own).
- *Edge to define:* "expiring soon" threshold for nudging renewal; whether buying a broader plan (e.g. Platform) while holding a single-course plan is allowed (upgrade path).

### Decision 6 — Re-validate cart at checkout; show diff; charge only a clean cart

**Decision:** Before charging, the server re-resolves every cart item. If anything changed — price up/down, item unpublished/deleted, now-already-owned, coupon expired/invalid, minimum no longer met — checkout STOPS, shows the student exactly what changed, and requires explicit re-confirmation. Only a validated cart is charged. On gateway decline: zero enrollments granted, clear error, allow retry (idempotency-protected).

**Reason:** Prevents silent price mismatches, surprise dropped items, and double-grants. Aligns with the existing server-side price re-resolution (prices never trusted from the client) and the checkout idempotency guard.

**Alternatives considered:**
- *Charge at shown price, reconcile* — smoother but silently drops items / honors stale prices; rejected (surprise + dispute risk).
- *All-or-nothing hard fail* — predictable but punishes a one-bad-item cart with no guidance; rejected in favor of show-diff-and-reconfirm.

**Impact:**
- *UX:* Checkout needs a "your cart changed" interstitial (old→new price, removed items, dropped coupon) before the pay step.
- *Backend:* A pre-charge validation pass returning a structured diff; `checkoutService` already re-resolves prices — extend it to emit the diff instead of silently proceeding. Keep the single atomic charge + per-item enrollment; on decline, ensure no enrollment/transaction is written (verify rollback semantics).
- *Edge:* concurrent admin edit during checkout, coupon usage-limit hit between cart and pay, partial gateway success (charge ok but enrollment write fails → reconciliation/idempotent replay).

### Decision 7 — Distinct surfaces per purchasable type + upsell on course pages

**Decision:** Each purchasable type gets its own discoverable surface AND every course page cross-sells broader access when available:
- `/courses/[id]` — course detail + buy; **plus** contextual upsell ("Included in Bundle X — get 9 more", "Subscribe to {Category} for all of it", "Get Platform access").
- `/bundles/[id]` — bundle contents + buy.
- `/categories/[id]` — courses in the category + "Subscribe to this category".
- `/pricing` (or `/plans`) — Platform subscription plan(s).
- Cart mixes any of these (FR-18).

**Reason:** Distinct surfaces give each object a real merchandising home and scale well; course-page upsell drives AOV by surfacing the cheaper-per-course bundle/subscription at the moment of intent. Combines the strengths of "distinct surfaces" and "courses-first upsell."

**Alternatives considered:**
- *Distinct surfaces only* — good browse, misses point-of-intent upsell.
- *Courses-first, plans secondary* — light build, weak merchandising for bundles/categories.
- *Courses only for now* — fastest but defers FR-18 breadth; rejected.

**Impact:**
- *UX/IA:* New routes (course/bundle/category detail, pricing). Upsell module on course detail that resolves "which broader plans include this course."
- *Backend:* Needs a resolver: given a course, find bundles/categories/platform plans that grant it, with prices — to render upsell. Public catalog (`getPublicLmsProfile`) must expand to expose bundles, category plans, and platform plans (not just courses).
- *Edge:* a course in multiple bundles (which to upsell — cheapest? most-courses?); upsell hidden if student already owns the broader plan (ties to Decision 5).

### Decision 8 — Sell "subscriptions" as fixed-term timed access (no auto-renew yet)

**Decision:** Until real recurring billing + Stripe exist, "subscription" plans are presented as fixed-term purchases — e.g. "Platform access — 30 days for $X" — using the existing Expiration-Period (`EXPIRES_AFTER_X`) policy. No auto-renew; the student re-buys (or requests extension) to continue. Copy must never imply automatic recurring charges.

**Reason:** Delivers the actual value (time-boxed platform/category access) honestly, without promising renewal the system can't perform. Reuses an already-implemented access policy. Clean upgrade path to true auto-renew later.

**Alternatives considered:**
- *Hide subscriptions* — most conservative but removes the time-boxed access product entirely; rejected (the value is real, only the auto-renew is missing).
- *Show with "auto-renew soon"* — implies billing that won't fire; dispute risk; rejected.

**Impact:**
- *UX:* `/pricing` and category pages frame these as "X days of access," with a renewal prompt as expiry nears (ties to FR-16 extension + Decision 5 renew state).
- *Backend:* Map `SUBSCRIPTION` plans to the timed-access checkout path (snapshot `Expires_At = now + duration`). Keep `monetization_type` intact so a future renewal engine can adopt these plans without a data migration.
- *Future:* When Stripe + recurring billing land, flip these to true auto-renew; existing enrollments remain valid.
- *⚠️ Flag:* This is a deliberate product reframing of FR-14's "Subscription = recurring billing." Surface to stakeholders that auto-renew is explicitly deferred.

### Decision 9 — Admin-initiated refunds that revoke access; certificates retained

**Decision:** No self-serve refund button. A student requests a refund via support; an Admin issues it from the dashboard. Issuing a refund revokes the related enrollment(s) and writes a reversal/refund transaction record. Certificates already earned are retained.

**Reason:** Fits the admin-centric control model, keeps an audit trail, and avoids building gateway-refund automation + abuse guards before real payments exist. Retaining earned certificates avoids invalidating a credential the student legitimately completed.

**Alternatives considered:**
- *Self-serve refund window* — best student UX but needs gateway refund API (not built), completion-threshold rules, and abuse guards; deferred.
- *Defer refunds entirely* — smallest scope but leaves no dispute story; rejected (admin path is cheap and necessary).

**Impact:**
- *UX:* New admin action on a transaction ("Refund") with confirm + reason; storefront/student sees the enrollment disappear and a refunded status in order history.
- *Backend:* Refund action that (1) marks the `studentTransaction` refunded / writes a reversal row (FR-32 logging), (2) revokes/expires the matching enrollment(s), (3) leaves `issuedCertificate` intact. For multi-item carts, refund must target the specific item(s), not the whole charge group, unless full-cart refund.
- *Edge:* refunding one course of a bundle (revoke bundle access vs just that course); refund after partial completion; gateway-side refund left manual/off-platform until Stripe lands.

### Decision 10 — On-platform post-purchase experience (no email yet)

**Decision:** After a successful purchase: an order-confirmation screen with a "Start learning" CTA, a persistent student **Order History / receipts** page, and an in-app **admin notification** of the sale (feeding transaction analytics, FR-32). **No email** at launch — email infrastructure is deferred; add receipts/notification emails when an email service exists.

**Reason:** Delivers the full on-platform purchase experience and admin visibility without blocking on email infra that isn't built. Order history gives students self-service for past purchases and access.

**Alternatives considered:**
- *Full incl. email* — ideal but blocked on an email service; deferred the email part only.
- *Minimal confirmation only* — no order history/notifications; rejected (weak self-service + no sale visibility).

**Impact:**
- *UX:* New student `Order History` page (lists transactions, status incl. refunded, links to content + downloadable receipt). Confirmation screen post-checkout.
- *Backend:* Student-facing transactions endpoint (the data exists via `studentTransaction`; today only an admin read exists — add a student-scoped list). Reuse `notification` model for the admin sale notification.
- *Future:* Drop in email receipts + abandoned-cart emails once email infra lands.

---

## UX states to design (Step 3 — recommendations, not blocking decisions)

- **Empty cart** — illustration + "Browse courses" CTA; show saved-for-later if added later.
- **Empty catalog / no published courses** — friendly placeholder (admin-tenant may be mid-setup); for a private/commerce-off tenant, no pricing surfaces at all (Decision 1).
- **No plans on an item** — item not purchasable: hide buy, show "Not available" or hide the card (ties to hybrid per-asset rule under Decision 1).
- **Loading** — skeletons on catalog/detail/cart; disabled pay button with spinner during charge (prevent double-submit; pairs with idempotency).
- **Error** — gateway decline (Decision 6), network failure mid-checkout (idempotent retry), item-changed diff interstitial (Decision 6), coupon invalid/expired/limit-reached inline on cart.
- **Auth detour** — guest clicks Buy → login/signup → return to the exact item/cart (Decision 2 "pending item" resume).

## Open sub-questions parked for later passes

- Merge-on-login: anonymous (localStorage) cart → server cart reconciliation rule (Decision 3).
- Coupon entry UX: where applied (cart vs checkout), stacking (single coupon assumed — confirm), per-student usage limits.
- Multi-bundle upsell selection: which broader plan to surface when several include a course (Decision 7).
- Upgrade path: buying Platform while holding a single-course plan — credit/no-credit (Decision 5).
- "Expiring soon" threshold for renewal nudges (Decisions 5 & 8).
- Currency display & multi-currency at the storefront (gateway supports currency; storefront presentation undecided).
- Tax/VAT handling (not in scope today — flag for real-payments phase).

## ⚠️ Schema / requirement tensions flagged

1. **Server `cart` collection** is new, not in `db_design` (Decision 3) — deliberate addition like `courseProgress`.
2. **Subscription reframed** as fixed-term timed access; FR-14 auto-renew explicitly deferred (Decision 8).
3. **Real payments**: Stripe is simulated; all decisions above assume the Mock path until Stripe + refunds + recurring billing are built.
4. **Student-scoped transactions read** endpoint needed for Order History (Decision 10) — only admin read exists today.

---

## Review session: Feature 2 — Monetization & Access

**Goal:** How admins price/package access and how the system grants, scopes, expires, and extends it.
**Users:** Admin (authors plans, reviews extensions), Student (consumes, requests extensions), system (snapshot + enforce expiry).
**Entities:** `monetizationPlan`, `enrollment` (Expires_At snapshot), `extensionRequest`, `coupon`.
**Current state:** Plans create/list/get only (no update/delete route). Access is OR across Course/Bundle/Category/Platform; `isActive` = Expires_At null or future; expiry snapshotted at purchase.

### Decision 11 — An asset can have multiple active plans (pricing tiers)

**Decision:** A single asset (course/bundle/category/platform) may have several active monetization plans; the student chooses one at the buy step (e.g. "$49 lifetime" vs "$19 / 30 days" vs "free 7-day trial").

**Reason:** Matches real pricing strategy (tiers, trials, time-boxed vs lifetime) and the "Shopify-for-LMS" positioning. The schema already allows multiple plan docs per asset_id.

**Alternatives considered:**
- *Exactly one plan per asset* — simplest buy UI but no tiers/trials; rejected.
- *One paid + optional free trial* — covers the common funnel with less complexity; rejected in favor of full flexibility, but its constraints inform validation (see impact).

**Impact:**
- *UX (storefront):* Buy area becomes a **plan selector** (price + policy per option). Ties to Decision 5 — "owned" state must consider access obtained via ANY tier.
- *UX (admin):* Plan authoring must list multiple plans per asset and prevent confusing duplicates (e.g. two identical lifetime plans).
- *Backend:* Drop any implicit one-plan assumption; validation should guard against nonsensical combos (duplicate identical tiers). Checkout already takes a specific `monetizationPlanId`, so multi-tier works without core changes.
- *Open:* trial→paid transition (does completing a trial block re-buying the trial? convert to paid?), and how upsell (Decision 7) picks which tier to surface.

### Decision 12 — Plans are editable anytime; archived, never hard-deleted

**Decision:** Admins can edit a plan's price/policy at any time; edits affect **future purchases only** (existing access is already snapshotted at purchase, so it's untouched). Plans are never hard-deleted — "delete" = **archive** (removed from storefront, retained for history/reporting).

**Reason:** Preserves transaction (FR-32) and enrollment integrity, avoids the "Unknown asset" problem entirely (plan always resolvable), and prevents admins from being blocked on removing obsolete-but-purchased plans. Snapshotting already makes mid-life edits safe for existing students.

**Alternatives considered:**
- *Edit, block delete if used* — leaves obsolete plans cluttering forever, no clean hide; rejected.
- *Snapshot name onto records (denormalize)* — robust but a schema change; demoted to optional hardening since archiving already keeps names resolvable.

**Impact:**
- *UX:* Admin plan list needs Edit + Archive (with confirm: "existing students keep their access; this only hides it from new buyers"). Archived plans filtered out of storefront + plan selector (Decision 11).
- *Backend:* **Add PUT (edit) + an archive flag/route** to `monetizationPlans` (currently create/list/get only). Storefront/catalog queries must exclude archived. Checkout must reject archived-plan purchases.
- *Edge:* archiving the *only* plan on an asset → asset becomes non-purchasable (ties to empty-state in Decision 1 hybrid rule); editing price while item sits in someone's cart → caught by checkout re-validation (Decision 6).

### Decision 13 — On expiry: lock content, keep progress, prompt renewal

**Decision:** When access expires, content is locked (no video/quiz access) but the enrollment + progress (and quiz history) are retained. The course stays in "My Learning" with an "expired / Renew to continue" state. Re-buying resumes exactly where the student left off.

**Reason:** Maximizes re-conversion and respects the student's invested effort; resume-on-renew is a strong incentive. Retaining progress is cheap and standard for LMS.

**Alternatives considered:**
- *Lock + hide from My Learning* — cleaner active list but weaker renewal nudge; the "expired badge in place" approach wins for conversion. (Could add an Expired filter later.)
- *Full revoke (wipe progress)* — punishes returning students, kills resume; rejected.

**Impact:**
- *UX:* "My Learning" cards render an expired state + Renew CTA (ties to Decision 5 renew button + Decision 8 timed access). Course player must gate content when the enrollment is inactive while still showing the progress bar.
- *Backend:* `courseAccessService.isActive` already distinguishes active vs expired — the player/read paths must treat "expired enrollment exists" differently from "never enrolled" (locked-but-visible vs absent). Progress docs are never deleted on expiry.
- *Edge:* certificate already earned before expiry → retained (consistent with Decision 9); does an expired student keep certificate download? (Yes — certificates are permanent, FR-22.)

### Decision 14 — Extension requests: eligibility window + manual admin approval with explicit new date

**Decision:** A student may request an extension only within a window around expiry (e.g. expiring ≤X days OR expired ≤Y days), only if the plan's `allow_extension_request` is on, with one pending request at a time and a required reason. The admin manually approves — setting an explicit new expiry date (with +30 / +90 quick presets) — or disapproves with a note. Both sides get notified.

**Reason:** Honors FR-16's *manual* approve/disapprove intent, prevents premature/spam requests, and keeps the admin in control of how much extension to grant. The backend already supports message + approve-with-newExpiresAt + disapprove-with-note.

**Alternatives considered:**
- *Always requestable* — noisy, more admin load, early requests; rejected.
- *Plan-driven auto-grant* — least admin work but removes the manual judgment FR-16 explicitly requires; rejected.

**Impact:**
- *UX (student):* "Request extension" appears on expired/expiring courses (Decisions 5 & 13), with reason field; blocked if a request is pending or plan disallows. Status visible (pending/approved/denied).
- *UX (admin):* **An extension-requests review queue is needed in the dashboard** — the audit found the backend + API client exist but no admin page. Approve modal with date picker + presets + note.
- *Backend:* Add the eligibility-window check (currently it only blocks lifetime + duplicate pending + respects the plan flag). Wire `notification` on submit (to admin) and decision (to student).
- *Edge:* lifetime enrollments excluded (already enforced); extension after a fixed-end-date plan (set a new explicit date — fine); repeated extensions (allowed, one at a time).

### Decision 15 — Category/Platform access always includes future content (read-time scope)

**Decision:** Category and Platform access always grants whatever is in scope at read-time — current AND later-added courses — for the access duration. Keeps the current read-time resolution. The lifetime-economics risk is mitigated by steering admins toward *timed* category/platform plans (Decision 8), not by freezing scope.

**Reason:** Matches subscriber expectations ("all-access means all, including new"), and avoids per-enrollment course-list snapshots. The only risk (lifetime + category/platform = unlimited future content for one payment) is an admin pricing choice, surfaced as guidance rather than enforced.

**Alternatives considered:**
- *Snapshot scope at purchase* — protects lifetime economics but surprises subscribers and needs a membership snapshot; rejected.
- *Future-content only for timed plans* — cleanest economics but two behaviors to build/explain; rejected for now (revisit if lifetime all-access pricing becomes a problem).

**Impact:**
- *UX:* "All-access" messaging is honest; new courses light up automatically for holders. Admin plan editor should warn when setting a *lifetime* Category/Platform plan ("students keep all future content forever for one payment").
- *Backend:* No change — `courseAccessService` already resolves Category→`Category_ID` and Platform→all at read time. No snapshotting.
- *Future:* If lifetime all-access proves risky, introduce the "frozen lifetime / live timed" split (the rejected option) without breaking timed holders.

### Decision 16 — One coupon per checkout, with redemption caps, per-student limit, and validity window

**Decision:** A single coupon per checkout (no stacking). Each coupon supports an optional total-redemption cap, an optional per-student limit (e.g. once each), and an optional start/end validity window — in addition to the existing %/fixed discount, plan applicability, and minimum. Requires per-student redemption tracking.

**Reason:** Standard, abuse-resistant model; prevents infinite public reuse and one-person hoarding. Stacking adds disproportionate complexity (application order, minimum interactions) for little v1 value.

**Alternatives considered:**
- *One coupon, no limits yet* — fastest but a shared coupon is redeemable infinitely; rejected (abuse).
- *Allow stacking* — complex + abuse-prone; rejected for v1.

**Impact:**
- *UX (student):* One coupon field on cart; clear errors — invalid / expired / usage-limit reached / already-used-by-you / minimum-not-met / not-applicable-to-these-items (ties to Decision 6 re-validation).
- *UX (admin):* Coupon editor gains max-redemptions, per-student limit, and date range fields.
- *Backend:* Add `usageLimit`, `perStudentLimit`, validity dates to `coupon`, and a redemption ledger (count total + per student) checked atomically at checkout to avoid race-condition over-redemption. Re-validate at charge time (a coupon can hit its cap between cart and pay — Decision 6).
- *Edge:* coupon cap reached mid-checkout → diff interstitial drops the discount and re-confirms; refunded order (Decision 9) should release the redemption back.

---

## Review session: Feature 3 — Course & Content Authoring

**Goal:** Admin/Instructor authoring of courses, sections, content, prerequisites, certificate linking.
**Users:** Admin & Instructor (`manage_courses`), Students (consume published result).
**Entities:** `course` (Title required; Category/Certificate/Prerequisites/Instructor optional; `Sections[]` Video/Content/Quiz + `Section_Prerequisites`), `mediaFile`, `quiz`, `category`, `certificateTemplate`.
**Current state:** course now HAS `LMS_ID: required` (old gap fixed). NO status/published field — a course is live the instant it's created. Category not required. `Precentage_Of_Completion` not prohibited on Content sections. Course prerequisites stored but not gated at enrollment.

### Decision 17 — Course lifecycle: Draft → Published → Archived with publish-time validity checks

**Decision:** Introduce an explicit course status. **Draft** = author-only, never on storefront, freely editable. **Published** = visible/buyable, allowed only after validity checks pass (≥1 section, has a Category, has at least one active plan if the tenant has commerce on / the course is sellable, every section has a valid resource). **Archived** = hidden from storefront; already-enrolled students keep access.

**Reason:** Prevents half-built/empty courses leaking to the storefront (current risk), gives a safe retire path consistent with the archive philosophy in Decision 12, and scales to instructor workflows.

**Alternatives considered:**
- *Draft + Published only* — no clean retire-but-keep-students path; rejected (conflicts with archive approach).
- *Visibility boolean only* — minimal but allows publishing an empty/broken course; rejected.

**Impact:**
- *UX:* Course list shows status badges + Publish/Unpublish/Archive actions; a publish modal that lists failing checks. Storefront/catalog queries filter to Published only.
- *Backend:* **Add `status` (Draft/Published/Archived) to `course`** + a publish-validation service; `getPublicLmsProfile`/catalog must filter `status === Published`. ⚠️ SCHEMA FLAG: status field is an addition to `db_design` — surface it.
- *Edge:* unpublishing/archiving a course students are mid-progress in → they keep access (ties to Decision 13 lock/keep-progress only applies on expiry, not unpublish); publishing requires a category → forces resolution of Decision 18 (category required).

### Decision 18 — Live edits to published courses, with progress reconciliation + admin warnings

**Decision:** Edits to a published course apply immediately to all enrolled students. Progress is keyed to surviving sections: deleting a section drops its progress; adding a required section lowers completion % (and can un-complete a previously finished course). The admin is warned when an edit affects enrolled students ("N students are enrolled"). Completion is re-computed on any structural change.

**Reason:** Pragmatic for v1 without building course versioning. Instructors can fix real content issues; guardrails (warnings + re-computation) keep progress coherent.

**Alternatives considered:**
- *Draft revision + republish* — safest atomic push but needs a versioning/draft-of-published model; deferred (good v2).
- *Lock structure once enrolled* — protects progress but blocks legitimate fixes (forces course cloning); rejected.

**Impact:**
- *UX:* Edit screen shows an enrolled-count warning + a confirm on destructive edits (delete section, change type). Consider an "students may need to redo new sections" note.
- *Backend:* On section add/remove/reorder, re-run completion recompute (the learning service already recomputes completion). Section progress keyed by stable identity — ⚠️ today `Section_Prerequisites.section_id` and progress appear keyed by **array index**; reordering/deleting shifts indexes and can corrupt prereq links + progress mapping. **Flag: move to stable section IDs** (sections are currently `_id: false`).
- *Edge:* a re-issued certificate question — if completion drops after a cert was issued, the cert stays (Decision 9/13 retain-certificates); newly-added section won't retro-revoke a credential.

### Decision 19 — Hard-delete only an unused Draft; everything with history is Archive-only

**Decision:** A course may be hard-deleted only when it is a Draft with zero enrollments and zero transactions. Any course with history (enrollments, transactions, or issued certificates) can only be Archived (Decision 17). Transactions and certificates are always preserved.

**Reason:** Protects financial (FR-32) and credential (FR-22) records, prevents orphaned references and abrupt access loss, while still letting admins clean up test/junk drafts.

**Alternatives considered:**
- *Always archive only* — cleanest invariant but test drafts accumulate forever; rejected.
- *Hard-delete with cascade (keep txns)* — frees data but leaves transactions pointing at a vanished asset and yanks access; rejected (history confusion + UX harm).

**Impact:**
- *UX:* Delete action is contextual — "Delete" on an unused draft vs "Archive" on anything live/used, with a clear explanation why delete is unavailable.
- *Backend:* `deleteCourse` must guard on (status===Draft && no enrollments && no transactions); otherwise return a 409 steering to Archive. Pairs with Decision 17's status.
- *Edge:* a Draft that was once Published then unpublished but had enrollments → has history → Archive-only (delete guard checks history, not just current status).

### Decision 20 — Prerequisites gate the START of a course, not the purchase

**Decision:** A student may buy/enroll anytime, but cannot START a course until its prerequisite courses are completed. The course player shows a locked state ("Complete Course X to unlock"). The gate lives in the learning/access layer, not checkout.

**Reason:** Enforces FR-05's intent (prereqs must be completed) without blocking revenue or complicating carts. Buying early is fine; the learning gate guarantees the pedagogy.

**Alternatives considered:**
- *Block purchase + enrollment* — strict to "before enroll" wording but kills revenue and adds cart edge cases (prereq satisfied mid-cart); rejected.
- *Advisory only* — simplest but ignores "must be completed"; rejected (requirement deviation).

**Impact:**
- *UX:* Course detail shows "Requires: Course X" as info (not a buy-block). Player/`/learn` shows locked + a deep link to the prerequisite, with live unlock when it's completed. "My Learning" can show a "locked pending prerequisite" state.
- *Backend:* **Add a prerequisite-completion check to `courseAccessService` / learning entry** (currently prerequisites are validated only for existence at authoring time, never at access). Reuse `courseProgress.completed` to evaluate. Define "completed" = 100% (consistent with certificate issuance).
- *Edge:* circular prerequisites (must be prevented at authoring — confirm self/forward-ref guard covers cycles); a prerequisite course later archived/unpublished (treat as still-satisfiable if the student completed it; if never completed and now gone, unlock to avoid permanent deadlock).

### Decision 21 — Category required to publish (optional in draft) + FR-07 Content-percentage conformance

**Decision (a) Category:** A Draft may be saved without a category; **publishing requires a category** (enforced in Decision 17's publish checks). Storefront courses therefore always have a category.

**Decision (b) FR-07 conformance:** `Precentage_Of_Completion` is **prohibited on a Section_Prerequisite that points to a Content/PDF section** — validated and rejected at authoring; the admin UI hides the percentage input when the referenced prerequisite section is type Content. (Video/Quiz keep the percentage.) Logged as a straight FR-07 conformance fix.

**Reason:** Honors FR-05 and FR-07 without crippling work-in-progress authoring; Content has no meaningful "watch %," so a completion threshold on it is nonsensical (FR-07's explicit rule).

**Alternatives considered (category):**
- *Required always* — strict but blocks uncategorized drafts; rejected.
- *Keep optional* — needs an "Uncategorized" bucket and deviates from FR-05; rejected.

**Impact:**
- *UX:* Category select required only at publish; `CourseForm` hides/disables the section-prereq percentage field for Content-type prerequisites.
- *Backend:* `courseService.validateSections` must reject a `Precentage_Of_Completion` when the referenced prerequisite section's `Section_Type === 'Content'`; publish-check requires `Category_ID`.
- *Related technical fix (from Decision 18):* **section identity should move from array-index to stable IDs** so prerequisite links + progress survive reordering/deletion — prerequisite for the Content-type check to be reliable.

---

## Review session: Feature 4 — Assessment & Grading

**Goal:** Quiz authoring (question bank, learning outcomes) + student quiz-taking + grading.
**Users:** Admin/Instructor (`manage_assessments`), Student (takes quizzes), system (auto-grades MCQ).
**Entities:** `quiz` (name, questions[], optional pass_percentage; NO course field), `question` (text, optional image, optional LearningOutcomeId, MCQ options/correctAnswer index, Essay GradingRubric), `learningOutcome`, `quizSubmission` (questionIdsSnapshot, outcomeBreakdown, essays `pending`).
**Current state:** MCQ auto-graded; Essay = pending placeholder (no AI, no manual route); re-submit blocked (one attempt); pass = scorePercent >= pass_percentage. Quiz reached only via section Resource_ID.

### Decision 22 — Attempts configurable per quiz (max attempts + best/last + cooldown)

**Decision:** Each quiz defines max attempts (1 / N / unlimited), which score counts (best or last), and an optional cooldown between attempts. Attempt count tracked per student per quiz.

**Reason:** Real assessments range from practice (unlimited, best) to final exams (single). A per-quiz setting covers all without forcing one global policy.

**Alternatives considered:**
- *Unlimited best-score* — simple/mastery-friendly but enables MCQ answer-farming for graded exams; rejected as the only mode.
- *Single attempt* — current behavior; too rigid (misclick/pending-essay strands student); rejected as the only mode.

**Impact:**
- *UX (student):* Quiz intro shows attempts remaining + cooldown; result screen offers Retake when eligible. "Best/last" displayed clearly.
- *UX (admin):* Quiz editor gains max-attempts, scoring-mode, cooldown fields.
- *Backend:* **Replace the hard 409-on-resubmit** with an attempt counter; store each attempt (or latest + best) on `quizSubmission`. Section-completion (for prereqs/certificate) reads the counting score (best or last). Re-evaluate completion after each attempt.
- *Edge:* attempt consumed but essay still `pending` (Decision 23) — does it count against the limit? (Recommend: a pending-essay attempt is "submitted" but the quiz isn't "passed" until graded; define interaction with completion.)

### Decision 23 — Essays graded by an external AI grader on submit, with admin override

**Decision:** On submission, an external AI grading service grades each essay against its reference answer + grading rubric, assigning points and written feedback. Completion/pass proceeds on the resulting score (no permanent `pending`). An admin can later review and override any AI score, which re-evaluates completion/certificate. The grader is provider-agnostic — the platform exposes a single grading seam and the AI service plugs in behind it.

**Reason:** Delivers FR-09's explicit "rubric guides the AI" design and the product's AI-grading promise; instant feedback keeps the learning loop unblocked (no more certificate deadlock). Admin override is the human safety net for disputes/erratic scores.

**Alternatives considered:**
- *Manual admin grading only* — reliable but slow, unscalable, contradicts the AI framing; rejected as the only mode (but it doubles as the fallback when the grader is unavailable, and as the override surface).
- *AI grade, auto-finalize (no override)* — fastest but no recourse for an unfair score; rejected (need the human safety net).

**Impact:**
- *UX (student):* Result screen shows the essay score + per-essay feedback + outcome breakdown; a note that scores may be reviewed. No indefinite "pending."
- *UX (admin):* A grading-review surface to inspect scores/feedback and override (with reason); override recomputes completion + may trigger/retract nothing (certs retained per Decision 9/13).
- *Backend:* **A grading seam** (`essayGradingService.gradeSubmissionEssays`) called synchronously from `learningService.submitQuizAttempt` after the submission is saved — input: question, reference answer, rubric, student answer, max points; output per essay: `{score, feedback}` validated server-side. Persist `aiScore`, `aiFeedback`, `overriddenScore?`, `gradedBy`, `gradedAt`; recomputation of section/course completion is done by the caller. The external grader is integrated behind this seam (provider/model is an implementation detail, not Claude-specific). Handle grader latency/failure gracefully (temporary "grading…" state, not a hard block). Re-use rubric/reference already stored on the question.
- *Edge:* grader down → essay enters a transient "grading in progress" state (admin can grade/override manually), not permanent pending; very long answers (token limits); prompt-injection in student answers (instruct the grader to treat the answer as untrusted content); cost controls per submission.
- *⚠️ Flag:* Introduces an external-AI dependency (credentials, per-grade cost) behind the grading seam — surface to stakeholders when the grader is integrated.

### Decision 24 — Default pass mark; failing keeps the section incomplete

**Decision:** If `pass_percentage` is unset, apply a sensible platform default (e.g. 50%) — and prompt admins to set one when the quiz gates a section. A score below the pass mark leaves the section incomplete (student retakes per Decision 22); the course can't reach 100% / certify until the quiz is passed.

**Reason:** Removes the "forgot to set pass mark → silent no-op gate" footgun and gives consistent, predictable gating for section prerequisites and certificates.

**Alternatives considered:**
- *Required-when-gating (graded vs practice modes)* — most precise but adds a quiz-mode model; deferred (default + prompt covers it more simply for v1).
- *Unset = always passes* — current behavior; silent footgun; rejected.

**Impact:**
- *UX:* Quiz editor shows the effective pass mark (default filled in, editable) + a hint when the quiz is referenced by a gating section. Result screen shows pass/fail against the mark.
- *Backend:* `learningService` applies a default `pass_percentage` when absent; section completion + certificate eligibility already key off `scorePercent >= pass_percentage` — ensure the counting score respects Decision 22 (best/last) and Decision 23 (post-AI-grade essay scores).
- *Edge:* a quiz with essays — pass/fail must wait for AI grading to finish (Decision 23 transient state), not evaluate on the MCQ-only partial; changing a pass mark after submissions exist → re-evaluate affected completions (or apply only to future attempts — confirm; recommend future-only to avoid retroactively un-completing students).

### Decision 25 — Quizzes are LMS-scoped & reusable; "associated to a course" via section placement

**Decision:** Quizzes stay course-agnostic and LMS-scoped; a quiz is associated with a course by being placed in one of its sections (and may be placed in several). Questions remain in the shared LMS question bank. FR-08's "associated with a specific Course" is satisfied contextually per placement, not by a hard `course_id`.

**Reason:** Matches the current implementation and maximizes reuse (a placement test or shared assessment can serve multiple courses) without a migration. Avoids over-constraining for a wording nuance.

**Alternatives considered:**
- *Bound to one course (course_id)* — strict FR-08, cleaner ownership/analytics, but no reuse + needs schema field & migration; rejected for v1.
- *Reusable but track usage* — good middle ground; partially adopted (see impact) as the safe edit story.

**Impact:**
- *UX:* Quiz library is LMS-level. When editing a quiz, **show which courses/sections use it and warn if multiple** (adopting the useful half of the rejected option) — prevents surprise cross-course breakage (ties to Decision 18 live-edit warnings).
- *Backend:* No quiz schema change. Add a resolver "courses/sections referencing this quiz" (scan `course.Sections.Resource_ID`). Per-course analytics derive from submissions tagged with the course context (submissions already carry course context).
- *Edge:* same quiz reused across two courses → submissions must record WHICH course/section the attempt was for (they do, via the learning entry) so completion/analytics don't bleed across courses; deleting a quiz used by a section → block or warn (ties to Decision 19-style guard).

### Decision 26 — Learning Outcome stays OPTIONAL on questions (deliberate FR-08 deviation)

**Decision:** Tagging a question with a Learning Outcome remains optional. Untagged questions fall into a "General" bucket. Wrong-answer feedback uses outcomes where present (per-outcome score + a "review these" list) and "General" otherwise.

**Reason (user's call):** Lower authoring friction; forcing an outcome on every question slows quick quiz creation. Product owner accepts weaker remediation in exchange for speed.

**⚠️ Requirement tension flagged:**
- Deviates from **FR-08** ("every question must be tagged with a specific Learning_Outcome").
- Weakens **FR-12** ("identify curriculum topics for incorrect answers") — untagged misses can only point to "General," not a specific topic.

**Alternatives considered:**
- *Require outcome; outcome-level review* — satisfies FR-08+FR-12 with existing data; rejected by user for friction.
- *Require outcome + outcome→section mapping* — richest remediation (deep-link to the lecture) but needs new mapping data; rejected.

**Impact:**
- *UX:* Outcome field is optional in the question editor; result screen shows outcome breakdown when available, "General" otherwise. Consider a soft nudge ("untagged questions won't give students topic-specific review") without blocking.
- *Backend:* No change to current optional behavior; keep the "General" fallback in `learningService` outcome breakdown.
- *Revisit trigger:* if analytics/remediation quality matters later, flip to required (the "outcome-level review" option) — additive, low-risk.
- *Recommendation on record:* consider requiring outcomes only on **graded/gating** quizzes while leaving practice quizzes free — a middle path if the friction concern is mainly about quick practice quizzes.

---

## Review session: Feature 5 — Certificates

**Goal:** Custom certificate templates + automatic PDF issuance on completion + student access.
**Users:** Admin/Instructor (`manage_certificates`), Student (earns/downloads), 3rd parties (verify).
**Entities:** `certificateTemplate` (Name, background_url, Dimensions, fields[x/y, font, color, alignment]), `course.Certificate_Template_ID`, `issuedCertificate` (certificate_Id, student_id, course_id, file_url, issued_at).
**Current state:** On 100% completion (+passing quizzes) renders fixed PDF (pdf-lib) to /uploads, idempotent; resolves Student Name/Course Title/Issuing Date/Instructor Name; "Certificate ID" placeholder renders blank; NO verification; issuance errors swallowed; files on local disk.

### Decision 27 — Certificate is an immutable snapshot (FR-22); changes only via explicit admin re-issue

**Decision:** An issued certificate PDF is frozen at issuance — a permanent record of what was true then. Template redesigns, name corrections, or course retitles never alter previously issued certificates. Admin "Re-issue" is an explicit, deliberate action (not automatic).

**Reason:** Matches FR-22's "fixed PDF," how real credentials behave, and keeps any shared/printed copy valid. Avoids silent regeneration breaking external references.

**Alternatives considered:**
- *Living certificate* — auto-reflects current data but breaks the permanent-record guarantee and shared copies; rejected.
- *Snapshot + re-issue/revoke* — partially adopted: immutability is the default, with explicit admin re-issue (and revoke, see Decision 29) layered on.

**Impact:**
- *UX:* Students see a stable PDF. Admin gets an explicit "Re-issue" only where justified (e.g. legal name change) — produces a new record, doesn't mutate the old file.
- *Backend:* Keep render-once + idempotent issuance. Re-issue = generate a new `issuedCertificate` (supersede prior) rather than overwriting the file. Field values are snapshotted at render (already the case).
- *Edge:* template later edited/deleted → past certs unaffected (file already rendered); resolve "Instructor Name" at issuance time from the course's instructor (snapshot), so a later instructor change doesn't matter.

### Decision 28 — Unique certificate ID + public per-tenant verification page (with QR)

**Decision:** Every issued certificate gets a unique, hard-to-guess ID printed on the PDF (resolving the currently-blank "Certificate ID" placeholder). A public per-tenant page lets anyone enter or scan the ID to confirm holder name, course, issue date, and validity (Valid / Revoked). An optional QR code on the certificate links straight to that page.

**Reason:** Turns the PDF into a verifiable credential (employer trust), and fixes the broken placeholder. Standard for any serious certificate product.

**Alternatives considered:**
- *Unique ID only, no page* — fixes the field but leaves certs unverifiable; rejected (half a feature).
- *Defer verification* — smallest scope but certs stay display-only + placeholder stays broken; rejected.

**Impact:**
- *UX:* Public verification route under the tenant domain (e.g. `/verify/[certId]`), themed via the storefront shell (`--site-*`), showing a Valid/Revoked result. Certificate editor can place the Certificate ID + a QR field.
- *Backend:* `issuedCertificate.certificate_Id` becomes a unique, unguessable public token (already a field — ensure uniqueness + non-sequential). `buildFieldValues` must resolve `Certificate ID` (currently blank) and support a QR field. Public read endpoint returns only safe fields (name, course, date, status) — no PII leakage. Respect tenant scoping.
- *Edge:* revoked cert (Decision 29) → verify shows Revoked; verifying a non-existent ID → "Not found"; privacy — confirm how much of the student name is shown publicly (full name vs initialed) per tenant preference.

### Decision 29 — Reliable, tracked issuance + admin issue/re-issue/revoke/retry

**Decision:** Certificate issuance is tracked, not fire-and-forget. A failed generation is recorded (status `pending`/`failed`) and retried; the student sees a "certificate generating…" state rather than silence. Admins get manual controls: issue, re-issue (Decision 27), revoke (invalidates the verification result, Decision 28), and retry failed issuances.

**Reason:** A completed student silently getting no certificate is a serious bug; revoke is needed to back Decision 28's verification; manual issue covers edge cases (manual enrollment completions, corrections).

**Alternatives considered:**
- *Reliable, no manual tools* — fixes the bug but defers admin management + leaves Decision 28 revoke unbacked; rejected.
- *Keep best-effort* — silent failures persist; rejected.

**Impact:**
- *UX (student):* Certificate area shows Issued / Generating / (rare) Issue-failed-contact-support states, not a missing entry.
- *UX (admin):* A certificates management view per course/student with Issue / Re-issue / Revoke / Retry actions + reason on revoke.
- *Backend:* **Add `status` to `issuedCertificate`** (issued / pending / failed / revoked) and stop swallowing errors in `issueIfEligible` — record + retry (queue or on-next-visit recompute). Revoke flips status (verification page reads it). Manual issue reuses the render path with eligibility override + audit (who/why).
- *Edge:* retry idempotency (don't double-issue — keep the existing "already issued" guard keyed on (student, course)); revoke then re-complete; durable storage flagged (local `/uploads` — see global flags).

> **Implemented (Decisions 27–29).** `issuedCertificate` gained `serial` (public verification token), `status` (`issued`/`pending`/`failed`/`revoked`/`superseded`), immutable snapshot fields (`holder_name`/`course_title`/`instructor_name`/`verify_url`), and audit fields (`issued_by`/`error_message`/`revoked_*`/`superseded_by`). ⚠️ **SCHEMA FLAG:** these are additions to `db_design`'s `issuedCertificate` (Listing 21), in the same deliberate spirit as `courseProgress`/`cart`. Issuance is tracked (failures persisted, not swallowed); admin Issue/Re-issue/Revoke/Retry live on `/api/issued-certificates`; public verification is `GET /api/lms/:domain/verify/:serial` rendered at the storefront `/verify/[serial]` (themed via `SiteShell`). The "Certificate ID" template field now resolves to `serial`, and a placeable **QR Code** field encodes the verify URL (adds the `qrcode` backend dep). Verify-URL base is configured via `STOREFRONT_PROTOCOL`/`STOREFRONT_BASE_DOMAIN`.

---

## Review session: Feature 6 — Roles & Team (RBAC)

**Goal:** Custom roles + permissions, multi-LMS membership, moderator invitations.
**Users:** Owner (full bypass), Members/moderators (role-limited), invited users.
**Entities:** `admin.Membership[]{LMS_ID, Account_type, Role_ID}`, `lmsRole{Role_Name, Permissions[]}`, `invitation`, `config/permissions.js` (PERMISSIONS catalog + OWNER_ACCOUNT_TYPE).
**Current state:** Roles validated vs catalog; invitations require an existing account (404 informs owner if none, per FR-02); accepting adds membership w/ role; permissions resolved per-request per-LMS; owner bypasses all checks.

### Decision 30 — Single owner per LMS, with accepted transfer and last-owner protection

**Decision:** Exactly one owner per LMS (the creator initially). The owner can transfer ownership to another member, who must accept; on acceptance the former owner becomes a regular member. The sole owner can never be removed or demoted until they transfer. No path can orphan an LMS.

**Reason:** Clear accountability and a single keys-to-the-kingdom account, with a real-world succession path (owner leaves the org) and a hard guard against orphaning.

**Alternatives considered:**
- *Multiple co-owners* — flexible but diffuses accountability and multiplies full-bypass accounts; rejected (can add a near-owner "admin" role via permissions instead).
- *Single owner, no transfer* — simplest but strands an LMS when the owner leaves; rejected (real-world gap).

**Impact:**
- *UX:* Team page shows the owner distinctly; "Transfer ownership" action (pick member → they accept via notification/invitation). Last-owner actions (remove/demote/delete-account) are blocked with an explanatory message.
- *Backend:* Enforce a single `owner` membership per LMS; **add a transfer flow** (initiate → target accepts → atomic role swap). Guard all member-removal/role-change paths against demoting/removing the last owner. Account deletion must check owned-LMS ownership first.
- *Edge:* transfer to a non-member (must invite+join first); pending transfer while owner deletes account (block); target declines (no-op).

### Decision 31 — Role edits apply live; deleting an assigned role is blocked

**Decision:** Editing a role's permissions takes effect immediately for every member holding it (next request — keeps the per-request resolution). A role that still has members assigned cannot be deleted; deletion is blocked with the assigned count and requires reassigning/removing those members first.

**Reason:** Keeps the simple, secure per-request permission model (no stale tokens) and prevents accidental privilege orphaning or silent permission changes.

**Alternatives considered:**
- *Delete reassigns to a default role* — smoother but silently alters people's access; rejected (surprise risk).
- *Versioned / effective-on-next-login* — predictable mid-session but introduces stale permissions and departs from the per-request model; rejected.

**Impact:**
- *UX:* Role editor warns "N members hold this role; changes apply immediately." Delete shows the blocker + a quick "reassign members" path. Optionally confirm on privilege-reducing edits.
- *Backend:* `deleteLmsRole` guards on assignment count (members with `Role_ID === role`); reject with 409 otherwise. Edit path unchanged (resolution already per-request).
- *Edge:* editing a role downward while a member is mid-action (next request enforces — acceptable); a member with no role / null Role_ID (define default = no permissions, owner unaffected); can't delete the role an invitation is pending against (block or detach).

### Decision 32 — Invite anyone; pending-until-join + expiry/revoke/resend

**Decision:** An owner can invite any email/phone. If no platform account exists yet, the invitation is stored as **pending** and auto-resolves when that person signs up (they're then prompted to accept and join with the assigned role). Invitations expire after N days (e.g. 14), and can be revoked or resent. A cold-invite email nudge is desirable but deferred with email infra; the pending-on-signup resolution works without email.

**Reason:** Smooth team onboarding — the owner shouldn't have to chase a teammate to self-register first. Lifecycle controls (expiry/revoke/resend) prevent stale/mistaken invites lingering forever.

**Alternatives considered:**
- *Existing-account-only + lifecycle (strict FR-02)* — simpler but forces a clumsy two-step onboarding for new people; rejected.
- *Minimal (current)* — no lifecycle, invites stuck forever; rejected.

**⚠️ Requirement note:** This **enhances FR-02** (which only "informs the owner that no account exists"). We replace the dead-end with a stored pending invite. Surface as an intentional improvement.

**Impact:**
- *UX:* Invite form accepts any email/phone; team page shows pending invites with status (pending/expired) + Revoke/Resend. New signup whose email matches a pending invite sees a "You've been invited to {LMS}" prompt.
- *Backend:* `invitation` gains `expires_at` + status (pending/accepted/revoked/expired); `sendInvitation` no longer 404s on missing account — stores pending keyed by email/phone. On `registerStudent`/admin signup, check for matching pending invites and surface them. Resend resets expiry; revoke invalidates.
- *Edge:* invite to an email that later signs up with a *different* identifier (match on the invited channel only); duplicate pending invites (block, per existing guard); invite to someone already a member (block, existing guard); role on the invite deleted before acceptance (Decision 31 — block role delete while invite pending, or detach).
- *Dependency:* cold-invite email requires the deferred email service; pending-on-signup path is the no-email fallback.

### Decision 33 — Instructors are attribution profiles (no login); course management is an admin role

**Decision:** An instructor is a profile record (name/bio/photo) attached to courses for display and the certificate "Instructor Name." Instructors do not log in. Anyone who manages courses is an Admin member with `manage_courses`. FR-21's "Course Instructor or Admin" is read as an admin acting on the course.

**Reason:** Matches the current implementation, keeps the permission model LMS-wide-simple, and avoids building per-course ownership scoping before it's needed.

**Alternatives considered:**
- *Login-capable, own-courses scope* — needed for true multi-instructor marketplaces but requires per-course permission scoping (a significant addition); deferred.
- *Decide later* — effectively chosen via "for now"; we proceed attribution-only AND explicitly flag instructor-login as a future feature.

**Impact:**
- *UX:* Instructors managed under `manage_instructors` as content records; selected on a course; rendered on storefront + certificates. No instructor auth surface.
- *Backend:* No change. `Instructor_ID` stays a reference; certificate "Instructor Name" resolves from it at issuance (snapshot, Decision 27).
- *Future compatibility:* Do NOT bake assumptions that block per-course scoping later — keep course→instructor as data, so an "instructor portal" with own-course role scoping can be added without rework.
- *Naming note:* `manage_instructors` = managing instructor *profiles*, not granting login — keep the distinction clear in UI copy.

> **Implemented (Decisions 30–33).** New `services/teamService.js` + `routes/team.js` (`/api/team`) provide the member roster, role change, removal, and **ownership transfer** (owner-only; target accepts → atomic owner swap, former owner → role-less member). Last-owner protection guards member removal and demotion; `accessService.requireOwner` gates owner-only actions; member management is gated by `manage_roles`. `roleService` gained live **edit** + a **delete guard** (blocked while any member/pending-invite holds the role, with counts surfaced as `assignedCount`). `invitationService` now **invites anyone** — a missing account stores a `pending` invite (no more 404) that resolves on admin signup (`adminService.signupAdminAccount`), plus `expires_at` (14-day TTL, lazy-expiry), **revoke**, and **resend**. The admin **Team & Roles** page and `NotificationBell` handle all of the above; transfers reuse the invitation accept/decline path. Instructors (Decision 33) unchanged — already attribution-only. ⚠️ **SCHEMA FLAG:** `invitation` gained `expires_at`, a `type` discriminator (`membership` | `ownership_transfer`), an extended status enum (`revoked`/`expired`), and optional `invitedAdminId` — deliberate additions to `db_design` (spirit of `courseProgress`/`cart`); the transfer flow reuses the invitation collection rather than adding one. **`client-frontend/` unaffected** (no admin/team surface). Standalone Mongo has no multi-doc transactions, so the swap uses promote-before-demote ordering (a failure leaves two owners, never zero).

---

## Review session: Feature 7 — Registration & Students

**Goal:** Admin-defined dynamic signup form + student lifecycle/management.
**Users:** Student (signs up, logs in, edits profile), Admin (defines fields, manages students).
**Entities:** `lmsConfiguration.regestiration_settings` (text/number/checkbox/fileupload + validation), `student` (LMS-scoped, status active|suspended), `enrollment`, `quizSubmission`, `studentTransaction`, uploaded files.
**Current state:** signup validated via `validateSubmission`; identity unique-within-LMS by email/phone; suspended blocked at login; DELETE student cascades enrollments + quiz submissions, keeps transactions; uploads are public URLs.

### Decision 34 — Fixed core identity (email/phone + password) + dynamic extras

**Decision:** Every registration form always includes mandatory system fields the admin cannot remove — an identifier (email and/or phone) plus password — and admins add custom fields (text/number/checkbox/file) as additive extras only. Login and password reset always function regardless of the custom form.

**Reason:** Closes a hidden lockout landmine: a fully-dynamic form could omit email/phone and break `loginStudent` + reset. Matches how authentication already works (email/phone identifier).

**Alternatives considered:**
- *Admin picks the identifier (e.g. custom Employee ID)* — flexible but reset needs a contactable channel that may not exist; deferred (could layer later).
- *Keep fully dynamic* — a misconfigured form locks everyone out; rejected.

**Impact:**
- *UX:* Registration editor shows locked system fields (identifier + password) at the top, then the admin's custom fields. Signup + login + reset forms bind to the system identity, custom fields stored alongside.
- *Backend:* Treat identity (email/phone + password) as guaranteed schema on `student`, separate from the dynamic `regestiration_settings` payload; validation merges system + custom rules. Ensure the registration-settings editor can't delete/disable identity fields.
- *Edge:* tenant wanting phone-only (no email) → reset via SMS (deferred email/SMS infra — flag); uniqueness scope is per-LMS (same person can exist in multiple tenants — Decision intentionally preserved).

### Decision 35 — Grandfather existing students; prompt for newly-required fields on next login

**Decision:** Registration changes never retroactively invalidate existing data. New/removed/changed fields apply to future signups. When a new REQUIRED field is added, existing students are prompted to fill it on next login (a "complete your profile" step) before continuing. Data for removed fields is retained but hidden. Tightened validation applies to future signups/edits, not retroactive lockouts.

**Reason:** Avoids mass lockouts from an admin tweak while still letting admins collect newly-required info. Preserves historical data integrity.

**Alternatives considered:**
- *Grandfather, no prompts* — least friction but data completeness drifts and new required info can't be enforced; rejected.
- *Re-validate everyone* — strongest consistency but an admin tweak can mass-block students; rejected (too risky).

**Impact:**
- *UX:* A gentle "complete your profile" interstitial on next login when required fields are missing; skippable for optional additions. Admin sees which fields are newly required.
- *Backend:* Compare a student's stored field set against current required fields at session start; flag missing-required. The validator already produces structured `{field, messages}` — reuse for the completion step. Keep orphaned field values rather than deleting on field removal.
- *Edge:* a field removed then re-added (old retained data resurfaces — acceptable); changing a field's TYPE (e.g. text→number) on existing values (treat as a new field/version to avoid corrupt coercion — flag); file field removed (keep the uploaded file refs; cleanup tied to Decision 36).

### Decision 36 — Student deletion = soft-delete/anonymize, retain financial + credential records

**Decision:** "Delete student" deactivates and anonymizes the student (strip PII, keep a tombstone reference). Transactions (FR-32) and issued certificates are retained but de-identified per policy; uploaded registration files are purged. The result preserves history while honoring privacy/erasure.

**Reason:** Avoids orphaned/`Unknown` history, keeps the audit/financial trail and the validity of issued credentials, and aligns with GDPR-style erasure (remove PII, keep aggregate/financial record).

**Alternatives considered:**
- *Hard-delete + purge (keep txns)* — cleanest removal but irreversibly destroys credentials + learning history; rejected.
- *Two options suspend vs erase* — good control; partially adopted — Suspend already exists (reversible block); this "Delete" IS the erase path. So we effectively have both.

**Impact:**
- *UX:* Admin student actions = Suspend (reversible, exists) and Delete/Erase (anonymize, irreversible) with a clear warning of what's retained vs purged. Certificate verification still resolves (de-identified or "issued to a removed account" per tenant policy).
- *Backend:* Replace hard cascade with: set `status=deleted`/anonymized, scrub PII fields + custom field values, purge uploaded files, retain `studentTransaction` + `issuedCertificate` (with a tombstoned student ref). Enrollments can be deactivated (access stops) but retained for history, or removed — confirm; recommend deactivate+retain for consistency.
- *Edge:* a deleted student re-signing up with the same email (new fresh record — old tombstone stays); certificate verification privacy (show "removed account"?); file purge from local `/uploads` (durable-storage flag applies).

> **Implemented (Decisions 34–36).** **D34:** `lmsService.normalizeRegistrationSettings` rejects custom field keys colliding with identity (`email`/`phone`/`phone_number`/`password`/`name`); `getRegistrationSettings` returns locked `systemFields` and the admin editor renders a read-only "System fields" panel. **D35:** `studentService.computeProfileCompletion` flags unfilled active+required fields; `loginStudent` + `getStudentProfile` carry `profileComplete`/`missingRequiredFields`, a new `GET /students/me/profile-status` backs the gate, and the storefront adds a themed `/complete-profile` interstitial (LoginForm + StudentShell redirect into it — grandfathered students fill new required fields on next login; login still issues the token). **D36:** `adminStudentService.deleteStudentForLms` now **erases/anonymizes** — scrub PII + custom values, `$unset` email/phone/password, purge uploaded files (`deleteUploadedFile`), **deactivate+retain** enrollments, **purge** quiz submissions + course progress + cart, **retain** `studentTransaction` + `issuedCertificate` (the cert `holder_name` snapshot keeps the PDF + public verification valid); the tombstone (`status:'deleted'`) is hidden from the admin roster and blocked at login. ⚠️ **SCHEMA FLAG:** `'deleted'` added to `student.status` enum — no new collections. **client-frontend** gains only the complete-profile interstitial. Out of scope (decision-flagged): password reset / email+SMS, field TYPE-change migration.

---

## Review session: Feature 8 — Payments Configuration

**Goal:** Per-tenant payment gateway setup that powers checkout.
**Users:** Admin (`manage_payments`), system (charges via tenant gateway).
**Entities:** `paymentGateway` (system catalog), `clientPaymentGateway` (per-tenant encrypted creds + active flag), adapters (base/Mock/simulated Stripe).
**Current state:** admin configures creds + toggles active; checkout charges tenant gateway; joined by `PaymentGateway.Name` (fragile); Stripe simulated; sandbox via env.

### Decision 37 — Tenant-direct payments, no platform commission (platform monetizes via SaaS)

**Decision:** Tenants use their own payment gateway; student funds flow directly to the tenant. The platform does NOT take a per-sale cut; SEBAYT monetizes separately (e.g. a SaaS subscription to use the builder). Matches the current architecture.

**Reason:** Vastly simpler payment model — no fund-splitting, connected accounts, payouts, fee ledgers, or marketplace compliance. Decouples platform revenue from tenant sales volume.

**Alternatives considered:**
- *Platform commission (Connect-style split)* — true marketplace economics but a major architecture + compliance build; rejected for now.
- *Flag as platform-level decision* — effectively honored: we proceed tenant-direct AND avoid choices that would block a future commission model.

**Impact:**
- *Architecture:* Keep per-tenant gateway credentials; checkout charges the tenant's gateway directly. No platform-side settlement.
- *Future compatibility:* Don't bake assumptions that block a later Connect/commission model — keep the gateway adapter abstraction clean and transactions attributable per tenant.
- *Note:* The platform's OWN billing of tenants (SaaS subscription) is a separate, currently-unbuilt concern — flag as out of scope for this storefront/commerce work.

### Decision 38 — Multiple active gateways; student picks payment method at checkout

**Decision:** A tenant can activate several gateways simultaneously; at checkout the student chooses among the active methods ("Pay with Stripe" / "Pay with PayPal" / local). Each method routes to its adapter.

**Reason:** Maximizes conversion across regions/preferences (a key storefront lever). The schema already supports multiple per-tenant gateway rows with active flags.

**Alternatives considered:**
- *One active default* — simplest but no regional flexibility; rejected.
- *Multiple active + admin priority/fallback* — resilient but fallback + partial-charge semantics add complexity for less user value than explicit choice; rejected for v1 (revisit for auto-retry).

**Impact:**
- *UX (student):* Checkout shows a payment-method selector listing active gateways (logo + label). Each drives its adapter's charge flow; idempotency keyed per attempt (Decision 6).
- *UX (admin):* `dashboard/payments` lists configured gateways with per-gateway Active toggles + `validateCredentials` before activation; clear which are live to students.
- *Backend:* Checkout resolves the chosen gateway by **ID, not by `PaymentGateway.Name`** — see Decision 39 (fixes the fragile string join). Each adapter implements `charge`; the selected adapter handles the transaction; `studentTransaction.GatewayType` records which was used (FR-32).
- *Edge:* a gateway deactivated while in someone's checkout → re-validation drops it, student re-picks (Decision 6); zero active gateways but commerce on → block checkout with an admin-facing config warning + student "payments unavailable" empty state; sandbox vs live per gateway (Decision 40 territory — flag).

### Decision 39 — Single base currency per tenant

**Decision:** Each tenant sets one base currency; all monetization plans are priced and charged in it; every student pays in that currency regardless of location. No conversion at launch.

**Reason:** Simplest and predictable, no FX risk or per-currency price lists. Standard starting point for an LMS builder.

**Alternatives considered:**
- *Tenant currency + display-only conversion* — friendlier but needs an FX feed for estimates; deferred (easy additive enhancement later).
- *Full multi-currency* — best conversion but per-currency price lists + gateway multi-currency + FX + rounding; rejected for v1 (large scope).

**Impact:**
- *UX:* A tenant-level base-currency setting; storefront shows all prices in it; checkout charges in it.
- *Backend:* Carry the tenant base currency from `lmsConfiguration` into plan pricing + the gateway charge; `studentTransaction.Currency` records it (FR-32 already has currency). Ensure the gateway/adapter is invoked with the tenant currency.
- *Future:* Display-conversion then full multi-currency are additive; keep currency explicit on plans/transactions so a later per-currency model doesn't require backfill.

### Decision 40 — Technical fix: join gateways by `_id`, not `PaymentGateway.Name`

**Decision (technical conformance, not a product choice):** Resolve `clientPaymentGateway` ↔ `paymentGateway` by `_id`, replacing the fragile string `Name` join called out as a known issue. Applies wherever checkout/config resolves the adapter (Decision 38 selection by ID).

**Reason:** The `Name` join breaks on renames/duplicates and is a known fragility; ID joins are stable and unambiguous.

**Impact:**
- *Backend:* Store the gateway `_id` reference on `clientPaymentGateway`; update lookups in the payment service + checkout to join by ID; migrate existing rows. Adapter still selected via the catalog's adapter name, but the link is by ID.
- *Risk:* low; mechanical refactor + one-time migration. Surface alongside the Decision 38 work since both touch gateway resolution.

> **Implemented (Decisions 37–40).** **D37:** unchanged — payments stay tenant-direct (no platform commission); the adapter abstraction + per-tenant attribution (now incl. `studentTransaction.PaymentGateway_ID`) keep a future Connect model open. **D38:** the storefront `/checkout/gateways` returns each active gateway's `id` + name + **logo**; the checkout picker renders logo + label and sends the chosen gateway `id`; activating a gateway (`toggleClientGateway`) **re-validates stored credentials** first and surfaces the failure. **D39:** a tenant **base-currency** selector (admin payments page → `GET|PUT /api/lms-configurations/:lmsId/currency-settings`, gated `manage_payments`, validated against a curated ISO-4217 list) edits `lmsConfiguration.Currency`; checkout + transactions + storefront prices already thread it (no conversion — relabel only). **D40:** `clientPaymentGateway` gained `PaymentGateway_ID` (stable `_id` join); `configureGateway` stores it, `getActiveGatewaysForCheckout`/`resolveActiveGateway` join by id (name fallback for un-migrated rows), both checkout paths charge via `getAdapterForClientGateway(clientGateway)`, and `backfillGatewayIds.seeder.js` migrates legacy rows. ⚠️ **SCHEMA FLAG:** `PaymentGateway_ID` added to `clientPaymentGateway` + `studentTransaction` (no new collections); `GatewayType` kept as a denormalized name. Real Stripe + sandbox-per-tenant remain the standing constraint (global `PAYMENT_SANDBOX_MODE` → MockAdapter).

---

## Review session: Feature 9 — Notifications

**Goal:** System notifications for events across the platform.
**Users:** Admins (team/sales/ops events), Students (learning/purchase events).
**Entities:** `notification` model + `notificationService`; currently fired for invitations.
**Current state:** in-app only; email deferred; surface appears admin-oriented.

### Decision 41 — Both audiences get an in-app notification center; channel-ready for email

**Decision:** Admins and students each get their own audience-scoped in-app notification center. Email is deferred, but the notification model is channel-ready so email can be added later without rework. This backs all the notifications earlier decisions assume.

**Reason:** Students need async nudges (grade ready, certificate issued, access expiring, invitation) that inline UI states can't fully cover; admins need operational alerts (sales, extensions, refunds). In-app-only keeps email infra out of scope for now.

**Alternatives considered:**
- *Admin-only* — less to build but students miss async nudges (renewal/grade/invite); rejected.
- *Both + critical email now* — best reach but pulls email infra into scope prematurely; rejected (deferred email is the standing constraint).

**Impact:**
- *UX:* Two notification centers — admin (in `frontend/` dashboard) and student (in `client-frontend/`, themed via `--site-*`), each with unread badge + list + read/dismiss.
- *Backend:* `notification` carries audience/recipient type (admin vs student) + LMS scope + event type + read state + a channel field (in_app now, email later). `notificationService` gains typed emitters reused by the events in Decision 42.
- *Edge:* a person who is both an admin and a student in different tenants (notifications scoped per role+LMS); deferred email means time-critical items (password reset) must have an in-app/alternate path until email lands (flag).

### Decision 42 — v1 event→audience notification matrix (all four categories)

**Decision:** All four event categories are in scope for v1, delivered in-app (email later, Decision 41):

| Event | Recipient | Source decision |
|---|---|---|
| Sale confirmed | Admin | D10 |
| Purchase receipt / order placed | Student | D10 |
| Refund issued | Student | D9 |
| Payment failed | Student | D6 |
| Access expiring soon | Student | D5, D13 |
| Access expired | Student | D13 |
| Extension requested | Admin | D14 |
| Extension approved / denied | Student | D14 |
| Manual enrollment granted | Student | D19 |
| Essay graded / score ready | Student | D23 |
| Essay score overridden by admin | Student | D23 |
| Certificate issued | Student | D22 |
| Certificate revoked | Student | D29 |
| Invitation received | Recipient | D32 |
| Invitation accepted | Inviter | D32 |
| Ownership transfer request | Target | D30 |
| Role / permission changed | Member | D31 |

**Reason:** These are the async events users can't discover by inline UI alone; each ties to a decision already made, so the matrix is the connective tissue of the whole system.

**Impact:**
- *Backend:* `notificationService` gains a typed emitter per event (event type, audience, LMS scope, payload, read state). Emit from the services that own each action (checkout, enrollment, extension, learning/grading, certificate, invitation/role).
- *UX:* Each notification deep-links to its object (order, course, request queue, cert, team page).
- *Edge:* dedupe/throttle "expiring soon" (one nudge, not daily); failed-payment notice must not leak gateway internals; high-volume admin sale notices may need grouping later (Decision 43 territory).

### Decision 43 — Read/dismiss now; preferences & digests deferred

**Decision:** v1 notifications support unread badge, mark-as-read, and dismiss. Per-user notification preferences (opt-outs) and digest/batching are deferred but the model leaves room (channel + type fields) to add them.

**Reason:** Read/dismiss is the minimum usable feed; preferences/digests are refinements better tuned once volume is observed (and most relevant once email exists).

**Impact:**
- *Backend:* `notification` has `read`/`readAt`; list + mark-read + mark-all-read + dismiss endpoints per audience.
- *UX:* Standard bell + unread count + list; no settings screen yet.
- *Future:* add preference toggles per event type + email digests when email infra lands (Decision 41).

> **Implemented (Decisions 41–43).** The `notification` model is now **audience-aware and channel-ready**: it gained `audience` (`admin`|`student`), `recipientStudentId` (alongside `recipientAdminId`), `channel` (`in_app`|`email`, defaulting `in_app`), and `readAt`, plus the full Decision 42 `type` enum. `notificationService` gained `notifyStudent`, a shared `notifyAdmins` fan-out (extracted from the old per-service loop and reused by sales/refund/extension), `tryNotifyStudent` (best-effort), and per-audience list / unread-count / mark-read / **mark-all-read** / **dismiss**. **All 17 matrix events** are wired from the services that own each action: receipt + payment-failed (`studentCommerceService`, failed-payment notice omits gateway internals), refund→student (`refundService`), extension-reviewed→student (`extensionRequestService`), manual-enrollment→student (`enrollmentService`), essay-graded/score-overridden→student (`quizSubmissionService`), certificate-issued/revoked→student (`certificateIssuanceService`), role-changed→member (`teamService`). The two **time-based** events (access-expiring/expired) are emitted by a new `services/accessExpiryService.js` with one-nudge-per-state dedupe, run via `node scripts/notifyExpiringAccess.js` (`npm run notify:expiry`) — **wiring it to a real scheduler/cron is deferred** (consistent with the SSL/Caddy-deferred stance). Admin surface: `frontend` `NotificationBell` gained mark-all-read, per-item dismiss, and deep-links. Student surface: a themed `StudentNotificationBell` (token-driven `.site-notif-*`, no hardcoded styles) in the storefront header, backed by `/api/lms/:domain/me/notifications*`. Tests: `Backend/tests/notifications.test.js`. ⚠️ **SCHEMA FLAG:** `notification` is **not in `db_design`** (already true); these additions are a deliberate extension in the spirit of `courseProgress`/`cart`.

---

## Review session: Feature 10 — Media Library

**Goal:** Admin uploads of course content (video, PDF/PPT) used as section resources.
**Users:** Admin (`manage_courses`), Students (consume via player).
**Entities:** `mediaFile` (File_Type Video/Content), referenced by `course.Sections[].Resource_ID`; `utils/upload.js` → local `/uploads`.
**Current state:** list/upload/delete; files served as PUBLIC URLs from local disk; same pattern for registration uploads + certificate PDFs.

### Decision 44 — Protect paid content via access-checked, short-lived signed URLs

**Decision:** Course content is served through an auth-checked path that verifies the requesting student has active access to that course, issuing short-lived signed URLs that expire. Public direct links no longer grant access. Closes the content-leak hole that undermines monetization.

**Reason:** Public `/uploads` URLs let anyone with a shared link consume paid content for free — a direct contradiction of the entire commerce model. Signed, access-checked delivery is the standard fix.

**Alternatives considered:**
- *Auth-gated proxy stream* — strongest (storage URL never exposed, range-aware) but backend bears streaming load; adopt the access-check now, evolve to object-store + signed URLs (and CDN) as the durable form. Effectively the same access model, different delivery mechanics.
- *Keep public (flag only)* — dev-only acceptable; rejected for production (revenue/security risk).

**Impact:**
- *UX:* Course player requests content; on access it gets a time-limited URL (transparent to the student). Expired/shared links fail gracefully ("session expired, reload").
- *Backend:* Add an access-checked content endpoint reusing `courseAccessService.canAccessCourse` (ties to Decisions 5/13/20 — active enrollment, not expired, prereqs as applicable) before returning a signed/streamed resource. Distinguish public assets (thumbnails, storefront images, certificate-verification) from protected ones (videos, content files).
- *⚠️ Flag:* current local-disk public serving must change; pairs with Decision 45 (durable storage). Certificate PDFs are student-private too — apply the same access check to cert downloads.
- *Edge:* video range requests/seeking under signed URLs; URL lifetime vs long videos (refresh mid-playback); registration file uploads are student-private (not course-gated) — protect by owner/admin scope.

### Decision 45 — Keep local-disk storage for now (flagged); recommend a storage abstraction

**Decision (user's call):** Persistent files (media, certificates, uploads) stay on local `/uploads` for now. Durability/scale is explicitly flagged as a pre-production infra task, not a launch blocker.

**⚠️ Requirement tension flagged:**
- Conflicts with **FR-22** ("stored permanently") — local disk is lost on redeploy and not multi-instance safe.
- Partial tension with **Decision 44** (signed URLs / protected delivery) — local serving must still gate access.

**Reason (user's call):** Pragmatic for the current dev/demo stage; avoids standing up object-storage infra prematurely.

**Alternatives considered:**
- *Object storage (S3) now* — the durable, correct foundation; deferred by user.
- *Abstract now, S3 later* — **strongly recommended on record**: a thin storage interface (put/get/sign/delete) with a local impl now makes the S3 move a config change. Not adopted as the decision, but logged as the recommended hedge.

**Impact:**
- *Backend:* No storage change now. Access-gating (Decision 44) still required even on local disk (serve protected files through an auth-checked route, not a static public path).
- *Risk owned:* redeploy/scale data loss; FR-22 permanence unmet until storage moves. **Must-fix before production with real students/payments.**
- *Recommended next step:* implement the storage abstraction even while staying local, so Decisions 44 + 45 converge cleanly later.

### Decision 46 — Block deletion of media referenced by a course section

**Decision:** A media file that is referenced by any course section's `Resource_ID` cannot be deleted; deletion is blocked with a list of the courses/sections using it (reassign/remove first). Unreferenced media can be deleted freely.

**Reason:** Prevents orphaned `Resource_ID`s that would break the course player. Consistent with the reference-guard pattern used for roles (D31), courses (D19), and quizzes (D25).

**Impact:**
- *UX:* Media library delete shows "used in N sections" and blocks with a jump to those courses.
- *Backend:* `deleteMediaFile` checks for referencing `course.Sections.Resource_ID` (and quiz references where applicable); reject with 409 + usage list otherwise.
- *Edge:* same media reused across multiple courses (reuse is fine; block delete until all references cleared); replacing a video in place (allowed — keeps the reference, swaps the file, ties to Decision 18 live-edit warnings).

> **Implemented (Decisions 44–46).** Protected content is now served **only** through an access-checked, short-lived **signed-URL** route, never the public static path. New `utils/storage.js` (Decision 45 hedge) is a thin local-disk abstraction (`PUBLIC_DIR` = `/uploads`, still static; new non-static `PROTECTED_DIR` = `storage/protected`) with `save/write/move/stream/stat/remove` — the seam for a future S3 swap. `utils/signedContentUrl.js` mints/verifies HMAC-SHA256 (`kind:id:exp`, keyed by `CONTENT_URL_SECRET`, falling back to `AUTH_TOKEN_SECRET`). The new `GET /api/content/:kind/:id?exp=&sig=` route (`routes/content.js` → `contentDeliveryService.js`) verifies the signature (the grant — no JWT, so `<video>`/`<iframe>` load it) and **streams with HTTP Range** for seeking. Signed URLs are minted only at access-checked points: `learningService.resolveSectionResource` (after the course access/lock gate), a mid-playback refresh endpoint `GET …/sections/:sectionId/content-url` (re-runs `canAccessCourse`), an admin preview `GET /api/mediafiles/:id/preview-url`, and `certificateIssuanceService.serializeIssued` (D44 — cert PDFs are student-private; now written to protected storage and served `kind=certificate`). Uploaded course media moves to `PROTECTED_DIR` on upload (`File_URL` holds the bare key). **D46:** `mediaFileService.deleteMediaFileForLms` blocks deletion of media referenced by any `course.Sections.Resource_ID` (409 + `usage` list) and cleans up the file otherwise (new `findCoursesReferencingResource`). A re-runnable `seeders/migrateProtectedMedia.seeder.js` moves legacy `/uploads` media + cert PDFs into protected storage and rewrites their keys (delivery has a legacy `/uploads` fallback for anything missed). Admin "View" fetches a signed URL on click; the player transparently refetches on URL expiry. ⚠️ **Flags:** local-disk durability (FR-22) remains the pre-production must-fix; **URL-ingested** media (admin pastes an external/`/uploads` URL via `POST /api/mediafiles`) is not moved to protected — only uploads are. New env: `CONTENT_URL_SECRET`. Tests: `Backend/tests/mediaDelivery.test.js`.

---

## Review session: Feature 11 — Theming & Domains

**Goal:** Per-tenant addressing (URL) + admin-controlled storefront appearance.
**Users:** Admin (subdomain, theme/content/sections), Students/visitors.
**Entities:** `lmsConfiguration.LMS_Domain` (single unique string), `Meta_Data.website` (theme+content+sections), `websiteDefaults.js`, `getThemeStyle` → `--site-*`.
**Current state:** creator types subdomain label → LMS_Domain; `/api/lms/:domain/*` exact match; NO subdomain/custom split; SSL/Caddy deferred; theming fully admin-driven.

### Decision 47 — Permanent platform subdomain + zero-or-more verified custom domains

**Decision:** Split tenant addressing into a permanent platform **subdomain** (always present, the canonical fallback) plus zero or more **verified custom domains** that resolve to the same LMS. Tenant resolution matches either the subdomain or any verified custom domain.

**Reason:** Clean, future-proof, and aligns with the deferred SSL story — the subdomain always works (a guaranteed canonical URL) while custom domains are additive and independently verified.

**Alternatives considered:**
- *Single domain field (current)* — minimal but loses the always-on canonical subdomain and complicates SSL/verification; rejected.
- *Subdomain + single custom domain* — simpler but blocks multi-domain/alias tenants later; rejected for the list form (small extra cost).

**Impact:**
- *Schema:* Evolve `LMS_Domain` into a `subdomain` (unique, permanent) + `customDomains[]` (each with verification + status). ⚠️ SCHEMA FLAG: this is the planned evolution CLAUDE.md anticipates — must still fit `db_design`; surface it.
- *Backend:* `resolveLmsByDomain`/`findLmsConfigurationByDomain` match subdomain OR a verified custom domain; canonical redirects to the subdomain optional. Keep `localhost` base for dev (no hardcoded prod domain, no HTTPS assumption — per CLAUDE.md).
- *Future:* SSL/Caddy provisioning per custom domain plugs in here later (Decision 49 territory) without re-modeling.
- *Edge:* same custom domain claimed by two tenants (unique constraint + verification ownership); unverified custom domain must NOT resolve.

### Decision 48 — Strict subdomain validation + reserved list; change allowed with redirect grace

**Decision:** Subdomains enforce format (`^[a-z0-9-]{3,63}$`, no leading/trailing hyphen), a blocked reserved-words list (www, api, admin, app, mail, static, cdn, assets, dashboard, login, etc.), and uniqueness. Changing a subdomain is allowed, but the old one redirects (or stays reserved) for a grace period to avoid dead links.

**Reason:** Prevents route/name hijacking (a tenant grabbing `api`/`admin`) and broken links/SEO on rebrand, while still letting tenants rebrand.

**Alternatives considered:**
- *Strict validation, change locked* — simplest integrity but rigid (rebrand forces a custom domain); rejected in favor of change-with-redirect.
- *Minimal validation* — collision/security risk (claimable `api`) + dead links; rejected.

**Impact:**
- *UX:* LMS-creation wizard validates the label live (available? reserved? valid format?) against the `.{base}` suffix; a settings screen to change it with a "this changes your URL; the old one redirects for N days" warning.
- *Backend:* Validation + reserved-list check on create/change of `subdomain`; on change, keep the old subdomain mapped (redirect) for the grace window, then release. Uniqueness across all tenants (and not colliding with custom domains).
- *Edge:* released old subdomain re-registered by another tenant after grace (acceptable, post-redirect); reserved list must cover any future platform route prefixes.

### Decision 49 — Custom domains require DNS verification; SSL provisioning deferred (designed-for)

**Decision:** Adding a custom domain requires DNS ownership verification (e.g. a CNAME/TXT record check) before it resolves; unverified domains never serve a tenant. Automatic HTTPS/SSL provisioning (Caddy) stays deferred per project guidance, but the model and flow are designed so it plugs in later without rework.

**Reason:** Prevents domain hijacking/squatting and matches the deferred-SSL stance in CLAUDE.md while keeping a clean future path.

**Impact:**
- *UX:* "Add custom domain" → show the DNS records to set → "Verify" → status (pending/verified/failed). Verified domains list with remove.
- *Backend:* `customDomains[]` entries carry verification token + status; resolver only matches verified entries (Decision 47). No HTTPS assumption in tenant-resolution code paths (per CLAUDE.md); `localhost` base for dev.
- *Deferred:* Caddy/auto-TLS issuance per verified domain — slot it in at verification success later.
- *Edge:* DNS changes/de-verification over time (periodic re-check); apex vs www handling; one domain → one tenant (ownership-verified uniqueness).

> **Implemented (Decisions 47–49).** `lmsConfiguration.LMS_Domain` was **renamed to `subdomain`** (canonical, unique, permanent) and gained `customDomains[]` (`{ domain, status: pending|verified|failed, verificationToken, verificationMethod, addedAt, verifiedAt, lastCheckedAt }`) + `previousSubdomains[]` (`{ subdomain, expiresAt }`). The model's `resolveDomainMatch(host)` (a single `$or` query) resolves a host to `{ lms, via }` matching the **subdomain**, a **verified** custom domain, or an **in-grace previous subdomain** — `findLmsConfigurationByDomain` wraps it (callers unchanged). **D48:** `adminService` gained `isValidSubdomain` (`^[a-z0-9-]{3,63}$`, no end-hyphens) + a much larger `RESERVED_SUBDOMAINS` (every platform route prefix); a new `domainService.changeSubdomain` parks the old label in `previousSubdomains[]` for `GRACE_DAYS = 30` and the storefront redirects old→canonical (`getPublicLmsProfile` returns `resolvedVia`/`canonicalSubdomain`; `client-frontend/app/page.js` issues the redirect). **D49:** `domainService.addCustomDomain` (global-uniqueness checked, returns the TXT/CNAME records) → `verifyCustomDomain` (real `dns.resolveTxt` token match, or auto-verify when `DOMAIN_VERIFY_SANDBOX=true`) → `removeCustomDomain`; only `verified` entries resolve. New routes on `/api/lms-configurations` (`subdomain-available`, `:lmsId/domains`, `:lmsId/subdomain`, `:lmsId/custom-domains[/verify]`). Admin UI: live subdomain availability in `CreateLmsWizard` + a **Settings → Domains** manager (`DomainsManager.jsx`). A re-runnable `seeders/migrateDomains.seeder.js` backfills `subdomain` from `LMS_Domain` and drops the legacy index. **SSL/Caddy stays deferred** (plugs in at verification success); no HTTPS assumed; `localhost` base for dev. New env: `DOMAIN_VERIFY_SANDBOX`. ⚠️ **SCHEMA FLAG:** the `subdomain` + `customDomains[]` split is the planned `db_design` evolution — `db_design`'s LMS listing note updated. Tests: `Backend/tests/domains.test.js`.

---

# Executive Summary — Product Review

Reviewed **11 features → 49 business decisions**, each logged with Decision / Reason / Alternatives / Impact. The product's backend spine is largely built; this review surfaced the **missing business decisions, hidden assumptions, and UX/edge gaps** before further development.

**Features covered:** 1) Storefront buying flow · 2) Monetization & access · 3) Course authoring · 4) Assessment & grading · 5) Certificates · 6) Roles & team · 7) Registration & students · 8) Payments config · 9) Notifications · 10) Media library · 11) Theming & domains.

## Cross-cutting themes that recurred
- **Re-validation at checkout** is the safety net for nearly every commerce concurrency edge (D6).
- **Reference-guards before deletion** (archive-not-delete) is the consistent pattern across plans, courses, roles, quizzes, media (D12, D19, D31, D25, D46).
- **Snapshot-at-event** vs live data: enrollments snapshot expiry (D15-ok), certificates immutable (D27), plan edits affect only future (D12).
- **Missing admin UI pages** recur: transactions/orders, manual enrollment, extension queue, plan edit/archive, coupon limits, certificate management, ownership transfer.
- **Missing student surfaces**: order history, notification center, verification page, renewal prompts.

## ⚠️ Cross-cutting flags (must be consciously owned)
1. **Schema additions vs `db_design` (north star):** server `cart` (D3), course `status` (D17), stable section IDs (D18/D21), `customDomains[]` split (D47), `issuedCertificate.status` (D29), coupon usage fields (D16). Each deliberate — surface them.
2. **AI dependency:** essay grading via Claude (D23) — first external-AI integration, API key + per-grade cost.
3. **Real payments not built:** Stripe simulated; refunds, recurring billing absent. All commerce decisions assume Mock until built (D8, D9, D37, D38).
4. **Email infra deferred:** notifications in-app only (D41); receipts, cold invites, password reset email all wait on it (D32, D34, D43).
5. **Storage durability:** local disk kept for now (D45) — conflicts with FR-22 permanence + D44 signed URLs; must-fix pre-production.
6. **Content leak:** public `/uploads` undermines monetization — signed/access-checked delivery required (D44).
7. **Deliberate requirement deviations:** optional learning outcomes vs FR-08 (D26); subscription reframed as timed access vs FR-14 (D8); invite-anyone enhances FR-02 (D32).

## Prioritized build backlog (derived from decisions)
**P0 — unblock core value & integrity**
- Student storefront buying UI: catalog/detail/cart/checkout/confirmation (D1-D10) + server cart (D3).
- AI essay grading + admin override (D23) — unblocks certificate deadlock.
- Content access protection (signed/access-checked) (D44) — stop paid-content leak.
- Course draft/publish + publish validity + stable section IDs (D17, D18, D21).
- Checkout re-validation + payment-method selection by gateway ID (D6, D38, D40).

**P1 — close admin/student gaps & policy**
- Missing admin pages: transactions, manual enroll, extension queue, plan edit/archive, coupon limits, cert management (D9,12,14,16,19,29,32).
- Student order history + notification center + both-audience notifications (D10, D41, D42).
- Access-lapse lock/keep-progress + renewal + extension governance (D13, D14, D5).
- Prerequisite start-gating, default pass mark, configurable attempts (D20, D24, D22).
- Plan tiers, archive-not-delete, coupon redemption ledger (D11, D12, D16).

**P2 — hardening & growth**
- Certificate unique ID + public verification page + QR (D28).
- Ownership transfer + last-owner protection + invite lifecycle (D30, D32).
- Subdomain/custom-domain split + verification (D47, D48, D49).
- Registration grandfather + profile-completion prompt + fixed identity (D34, D35).
- Soft-delete/anonymize students (D36); storage abstraction toward S3 (D45).

**Deferred (own as known gaps):** real Stripe + refunds + recurring billing; email infra; object storage; instructor login/portal; multi-currency; SSL/Caddy.

---

# Next steps
Use the prioritized backlog above as the development sequence, starting with the **P0** items (storefront buying UI, AI essay grading, content access protection, course publish lifecycle, checkout re-validation). Revisit the parked sub-questions and any decision when its requirement assumptions change (real payments, email infra, object storage). This document is the living source of truth for product/business rules — update a decision in place when it is revised, and append new ones as features are reviewed.
