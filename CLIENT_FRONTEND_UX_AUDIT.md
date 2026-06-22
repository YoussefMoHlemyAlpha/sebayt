# SEBAYT Client Storefront UX Audit

Date: June 21, 2026  
Scope: `client-frontend/` student storefront and the storefront controls in `frontend/.../dashboard/settings/`  
Method: Senior heuristic review of the implemented routes, components, responsive CSS, tenant theme system, and schema-backed product flows

## Implementation progress

Implemented in the current UX revision:

- Shared themed storefront shells, footer, skip links, focus treatment, and reduced-motion behavior.
- Guest/student navigation cleanup with a consolidated account menu.
- Server-confirmed checkout subtotal, coupon discount, and exact total due.
- Purchase-intent preservation through login and signup.
- Search, category filtering, sorting, result counts, and empty states in course discovery.
- Stronger course, category, bundle, and platform-plan decision hierarchy.
- Mobile-sticky access controls on detail pages.
- “Continue learning” prioritization, course-state grouping, concrete expiry dates, and improved empty states.
- Course-player previous/next navigation, last-section resume, mobile curriculum controls, and periodic video progress saving.
- Quiz timing visibility, semantic question groups, answered count, and unanswered-question confirmation.
- Improved form validation, password visibility controls, error summaries, focus recovery, and upload guidance.
- Shared account navigation across profile, certificates, and orders.
- Admin builder warnings, contrast checks, responsive preview widths, and removal of fictional preview metrics.
- Initial logical-property/RTL groundwork.

Still requiring explicit product/schema work:

- Course difficulty, estimated duration, language, audience, promotional video, ratings/reviews, and formal “what you’ll learn” content.
- Server-persisted last lesson/recent activity across devices.
- Full storefront localization and tenant locale configuration.
- Draft/publish website configuration and true shared-renderer preview architecture.
- Analytics instrumentation and a complete WCAG 2.2 AA manual audit.

## 1. Executive assessment

SEBAYT already has broad functional coverage: public discovery, course and bundle purchasing, dynamic registration, student profiles, order history, learning progress, quizzes, extension requests, certificates, notifications, and tenant-controlled themes.

The experience nevertheless feels messy because those capabilities are exposed as a collection of pages rather than one coherent student journey. The interface frequently reflects backend entities—Course, Category, Bundle, Platform Plan, Enrollment, Extension Request—more strongly than it reflects what a student is trying to do:

1. Find the right learning opportunity.
2. Understand whether it is suitable.
3. Know exactly what access they are buying.
4. Resume the most relevant next lesson.
5. Understand progress, deadlines, and outcomes.
6. Manage their account without leaving the learning context.

The primary UX problem is therefore not visual styling alone. It is weak product hierarchy.

### Overall UX maturity

| Area | Current state | Assessment |
|---|---|---|
| Functional breadth | Strong | Most required journeys exist |
| Information architecture | Weak | Commerce, learning, and account destinations compete in one navigation |
| Discovery | Weak | Catalog is a static collection with no search, filtering, sorting, or recommendations |
| Course decision support | Weak | Detail pages lack outcomes, audience, effort, access clarity, and instructor context |
| Checkout clarity | Medium-low | Functional but does not make the final charged total sufficiently explicit before payment |
| Learning experience | Medium-low | Content works, but progression and lesson navigation are underdeveloped |
| Mobile UX | Medium-low | Layout collapses, but key flows are not redesigned for mobile behavior |
| Accessibility | Low | Focus, announcements, semantics, motion, and keyboard patterns need systematic work |
| Tenant customization | Medium | Useful tokens and section controls exist, but content and preview fidelity are incomplete |
| Trust and polish | Medium-low | Generic copy, fabricated preview data, sparse states, and inconsistent shells reduce confidence |

## 2. Product principles for the redesign

Every storefront decision should follow these principles:

### 2.1 Student intent before database entities

Use “Explore,” “My learning,” and “Account” as the top-level mental model. Categories, bundles, plans, transactions, and enrollments should be presented inside those contexts.

### 2.2 One dominant action per state

A guest should see “Explore courses” or “Enroll.” An enrolled student should see “Continue learning.” An expired student should see “Renew” or “Request extension.” Avoid making equivalent actions compete.

### 2.3 State-aware interfaces

The same course must look different depending on whether the visitor is:

- A guest.
- Signed in but not enrolled.
- Enrolled and not started.
- In progress.
- Completed.
- Covered through a bundle/category/platform plan.
- Expiring soon.
- Expired.
- Blocked by prerequisites.

`BuyBox` already starts this pattern. It should become a storefront-wide design principle.

### 2.4 Theme control with usability guardrails

Admins should control brand expression, not fundamental usability. Navigation behavior, accessible contrast, form states, responsive layout, purchase clarity, and learning controls must remain safe regardless of tenant choices.

### 2.5 Progressive disclosure

Do not show every product concept at once. Introduce pricing choices only when a user has selected content. Introduce extension requests when access is relevant. Introduce certificates when progress makes them meaningful.

## 3. Highest-priority findings

### P0 — Fix before visual redesign

#### 3.1 The admin preview presents fictional trust data

The settings preview displays “25+ Courses,” “12 Instructors,” and “4.9 Rating,” regardless of tenant data. The live storefront correctly avoids fabricated ratings, creating a fidelity and trust problem between builder and output.

What to do:

- Feed the preview real catalog counts.
- Do not display rating until a real review/rating model exists.
- If live data is unavailable, use clearly labeled preview placeholders such as “Course count.”
- Make preview fidelity a release requirement: the editor and published storefront should use the same rendering primitives where practical.

#### 3.2 Theme/content rules are not consistently honored

The reusable `SiteShell` hardcodes the footer sentence instead of using `website.content.footerTagline`. Several labels and sections remain developer-controlled even though the project requires storefront copy and visibility to be admin-controlled.

What to do:

- Create one shared `StorefrontFooter` and one shared shell used by all tenant pages.
- Read footer copy, footer columns, announcement behavior, and optional branding from website config.
- Define which product-critical labels remain system-owned. “Pay now,” validation errors, and security messages should not become editable marketing copy.
- Add a configuration migration/default for every newly editable field.

#### 3.3 Checkout does not visibly show the discounted final total

The cart shows coupon-adjusted totals, but checkout displays the original subtotal and merely states that discounts will be reapplied. A student is asked to press “Pay now” without seeing a precise, confirmed amount after coupon validation.

What to do:

- Revalidate cart and coupon on checkout load.
- Display subtotal, discount, taxes/fees if applicable, and final amount charged.
- Label the payment button with the total: “Pay $49.00.”
- For zero-cost checkout, use “Complete enrollment,” not “Pay now.”
- Keep the button disabled until price and gateway validation are complete.
- Show a concise secure-payment explanation and gateway identity.

#### 3.4 There is no complete keyboard-focus system

Inputs receive focus styling, but links, buttons, course cards, navigation controls, notification controls, lesson controls, and custom radio-like cards do not have a global `:focus-visible` treatment.

What to do:

- Define a high-contrast token-driven focus ring.
- Apply it to every interactive element.
- Test the complete guest-to-course journey using keyboard only.
- Do not remove browser focus unless an equal or stronger replacement exists.

#### 3.5 Current frontend lint does not pass

`npm run lint` reports five errors:

- Checkout query-state initialization.
- Checkout-success transaction-state initialization.
- `Date.now()` during quiz rendering.
- Course-player load triggered through an effect pattern rejected by the current React rules.
- Notification unread load triggered through the same effect pattern.

These are engineering issues, but they affect UX quality through avoidable rerenders, unstable time behavior, and a weak release baseline.

What to do:

- Resolve all five errors before the redesign branch is treated as stable.
- Make lint and production build mandatory acceptance checks.
- Add component tests for checkout totals and course-player progression.

### P1 — Core journey redesign

#### 3.6 Navigation mixes three different product modes

The header combines catalog navigation, pricing, learning, certificates, profile, notifications, cart, and sign-out. Signed-in students can face too many controls, while account destinations are split between header and footer.

Recommended model:

Guest navigation:

- Explore
- Categories, if useful for the tenant
- Pricing only when platform-wide plans exist
- Sign in
- Create account
- Cart

Student navigation:

- Explore
- My learning
- A compact account menu containing Profile, Certificates, Orders, Notifications, and Sign out
- Cart only when commerce is enabled

Rules:

- Replace the text profile link plus separate sign-out button with one account menu.
- Put the notification badge inside or adjacent to the account control.
- Do not expose “Pricing” when there are no platform plans.
- Make “My learning” the visually dominant signed-in destination.
- Close mobile navigation on route change, Escape, and outside click.
- Trap focus if the mobile menu becomes a modal drawer.

#### 3.7 Catalog discovery is too primitive

The `/courses` page is a long static page containing courses, bundles, and categories. It has no search, filters, sort, pagination, or meaningful grouping.

What to do:

- Introduce a catalog header with result count and search.
- Add filters only when supported by real data:
  - Category.
  - Instructor.
  - Access state: available, owned, free.
  - Content type or duration only after those fields exist.
- Add sort: newest, title, and price where commerce is active.
- Separate Courses, Bundles, and Categories into tabs or clearly scoped blocks.
- Preserve filter state in the URL.
- Provide a “Clear filters” empty state.
- On mobile, use a filter sheet with an applied-filter count.
- Add pagination or incremental loading before catalogs become large.

Schema tension:

The current `db_design` does not define difficulty, estimated duration, language, rating, reviews, or learning-audience fields. Do not fake these. If product requirements need them, extend the authoritative course schema deliberately.

#### 3.8 Course cards do not answer enough questions

Cards show image, category, instructor, title, description, lesson count, and price. They do not distinguish learning state strongly enough or help students compare value.

What to do:

- Define card variants:
  - Discovery card.
  - Owned/in-progress card.
  - Bundle card.
  - Category card.
- For enrolled courses, prioritize progress and “Continue.”
- For guests, prioritize title, instructor, access label, and price.
- Replace generic “Academy instructor” with no label when instructor data is absent.
- Avoid displaying “0 lessons”; omit the metric if unavailable.
- Add a visible textual action so the entire-card link is not the only affordance.
- Ensure card titles align without forcing excessive fixed heights.
- Give meaningful alt text to informative thumbnails; use empty alt text only when the same information is already adjacent and the image is decorative.

#### 3.9 Course detail pages are not persuasive or informative enough

The page currently contains title, instructor, image, description, curriculum, prerequisites, upsells, and a buy box. It lacks the information architecture needed for a confident enrollment decision.

Recommended page hierarchy:

1. Breadcrumb.
2. Category and access-state badge.
3. Course title and concise value proposition.
4. Instructor identity.
5. Key facts available from real data.
6. Primary action and precise access terms.
7. “What you’ll learn.”
8. Curriculum with section count and types.
9. Prerequisites.
10. Instructor profile.
11. Related learning or better-value plan.

What to do now with existing data:

- Surface section count and content-type mix.
- Explain access terms near the price, not only in the plan label.
- Explain prerequisite consequences before purchase.
- Show the exact source of covered access: bundle, category, or platform.
- For an owned course, replace commerce prominence with progress and “Continue.”
- On mobile, use a sticky bottom action bar showing price/state and the primary action.
- Do not lead with “Get more for less” before the student understands the course. Move upsells after core decision content.

Schema tension:

“What you’ll learn,” target audience, effort, level, language, and promotional video are not clearly represented in the authoritative course schema. Treat these as explicit schema/product decisions, not frontend-only fields.

#### 3.10 Authentication interrupts context more than necessary

Login correctly preserves a `next` path, and buying can resume after authentication. Signup, however, sends the student to the homepage rather than consistently resuming the original action.

What to do:

- Carry `next` through login, signup, and profile-completion.
- After signup, resume the original course or purchase intent.
- Add show/hide password controls.
- Add “Forgot password” only when a real recovery flow exists.
- Validate email format before submit.
- Make required versus optional core fields explicit.
- Move focus to the first invalid field and provide an error summary linked to fields.
- Announce form errors and success states through an `aria-live` region.
- Preserve entered non-sensitive values after a recoverable server error.
- Explain upload limits before file selection.
- Show per-file progress, failure, removal, and replacement.

#### 3.11 “My learning” does not prioritize the next best action

The page presents a flat card grid. A student with many courses must scan all cards to decide what to do next.

What to do:

- Add a “Continue learning” hero for the most recently active incomplete course.
- Group or filter courses into:
  - In progress.
  - Not started.
  - Completed.
  - Expiring/expired.
- Sort in-progress courses by recent activity.
- Add search when enrollment count warrants it.
- Show access expiry as a concrete date, not only “Expiring soon.”
- Make prerequisite locks explain exactly what course must be completed.
- Keep extension requests secondary to the main learning action.
- Improve the empty state with a tenant-aware path back to the catalog.

Data requirement:

Recent activity and “last lesson visited” may require persistence beyond current progress percentage. Add it to the existing progress design rather than creating an unrelated tracking structure.

#### 3.12 The course player is a content viewer, not yet a strong learning flow

The current player has a section list and a content panel. It lacks clear previous/next progression, resume behavior, section context, and responsive lesson navigation.

What to do:

- Persist and reopen the last visited section.
- Add Previous and Next lesson controls.
- On completion, move focus to a clear “Continue to next lesson” action.
- Show “Lesson X of Y.”
- Make the curriculum sidebar sticky on desktop when height permits.
- On mobile, convert curriculum into an accessible drawer or accordion.
- Show lock reasons, not only “locked.”
- Display prerequisite thresholds in plain language.
- For videos:
  - Save progress periodically, not only at the end or manual completion.
  - Show required watch percentage when relevant.
  - Avoid offering “Mark as complete” if it defeats configured watch requirements.
- For documents:
  - Explain that opening or reading does not automatically mark completion if manual confirmation is required.
  - Provide download only when content policy permits it.
- For long courses:
  - Group sections into modules if a schema-supported hierarchy is introduced later.

#### 3.13 Quiz UX needs assessment safeguards

The current quiz renders all questions and submits immediately. There is no unanswered-question warning, navigation model, time-limit presentation, or confirmation step.

What to do:

- Show attempt rules before starting.
- Display the time limit before and during the attempt when configured.
- Show progress: “Question 3 of 10” or a question navigator.
- Warn before submitting unanswered questions.
- Preserve answers during accidental rerenders/navigation where policy allows.
- Confirm final submission.
- Distinguish “submitted,” “automatically graded,” and “awaiting instructor grading.”
- Present outcome feedback in plain language and connect weak outcomes to relevant course sections where that relationship can be supported.
- Use semantic fieldsets and legends for MCQ groups.
- Do not use color alone for pass/fail/review states.

#### 3.14 Account pages are disconnected from the main shell

Profile, login, signup, and profile completion use separate full-page shells. This reduces continuity and makes profile feel like a separate application.

What to do:

- Keep authentication pages minimal, but retain tenant identity and a predictable return route.
- Render profile inside the signed-in student shell.
- Create an account area with a local navigation:
  - Profile.
  - Certificates.
  - Orders.
  - Notifications, if a full page is added.
- Keep sign-out in the account menu, not as a prominent profile-page action.
- Clarify which fields can be edited and which identify the account.

#### 3.15 Empty, loading, and error states are generic

Many routes use a single skeleton block or short text such as “Loading…” and “Couldn’t load.” These states do not preserve page shape or help recovery.

What to do:

- Create reusable themed state components:
  - Page skeleton.
  - Card-grid skeleton.
  - Inline loading status.
  - Empty state with primary and secondary actions.
  - Error state with retry.
  - Offline/network state.
- Avoid exposing raw backend messages directly to end users.
- Keep technical detail available for logging, not primary UI.
- Use `aria-busy`, `role="status"`, and live announcements appropriately.

### P2 — Consistency, accessibility, and quality

#### 3.16 Responsive behavior collapses layout but does not fully redesign interaction

The CSS has sensible breakpoints, but several mobile-specific problems remain:

- Header tools can become crowded.
- The open menu is an inline wrapped row rather than a deliberate mobile navigation experience.
- Checkout summary is not sticky or persistent after stacking.
- Course curriculum becomes a long block above content.
- Coupon controls and verification forms can become cramped.
- Large hero and instructor imagery can consume excessive vertical space.

What to do:

- Design explicitly for 320 px, 375 px, 768 px, and desktop widths.
- Use a mobile account/menu drawer.
- Add a sticky mobile purchase/action bar.
- Collapse nonessential hero decoration on small screens.
- Stack form actions and coupon controls under approximately 420 px.
- Ensure touch targets are at least 44 by 44 CSS pixels.
- Test long tenant names, long course titles, Arabic content, and large dynamic forms.

#### 3.17 Reduced-motion support is missing

The interface uses smooth scrolling, hover transforms, image scaling, and skeleton animation without a `prefers-reduced-motion` override.

What to do:

- Disable smooth scrolling and nonessential transforms/animations for reduced-motion users.
- Keep state changes understandable without motion.

#### 3.18 Color contrast is not guaranteed for arbitrary admin colors

Foreground calculation uses a simple luminance threshold, but tenant-selected primary/accent colors can still produce weak contrast in muted surfaces, borders, focus states, and “primary-deep” text.

What to do:

- Validate theme choices against WCAG contrast thresholds in the admin editor.
- Show pass/fail feedback for text on primary, accent, page, and surface colors.
- Prevent saving combinations that make critical controls unreadable, or automatically derive safe alternatives.
- Add semantic status tokens for error, warning, success, and information instead of scattered fixed colors.

#### 3.19 Semantic and assistive-technology behavior is incomplete

Important improvements:

- Add a skip link to main content.
- Ensure one logical `h1` per page.
- Use `fieldset` and `legend` for checkbox and radio groups.
- Associate help and error text using `aria-describedby`.
- Add `aria-live` for asynchronous cart, coupon, upload, checkout, progress, and quiz messages.
- Give the notification popover correct dialog/menu semantics and keyboard handling.
- Add accessible names to icon-only cart, notification, dismiss, and menu controls.
- Do not rely on emoji alone for lock, complete, or celebration meaning.
- Ensure disabled lessons expose why they are disabled.
- Add language and direction support at the document/tenant level.

#### 3.20 Internationalization and RTL are not designed

SEBAYT is likely to serve tenants with Arabic and English content, yet copy is hardcoded in English and directional styles rely on left/right in several places.

What to do:

- Establish a storefront localization strategy before copy multiplies further.
- Store tenant content with locale-aware variants if multilingual tenant sites are required.
- Replace directional CSS with logical properties where possible.
- Test `dir="rtl"` across navigation, cards, checkout, player, forms, and notification UI.
- Format dates, numbers, and currencies using the tenant/student locale.
- Avoid English-only sentence construction around dynamic values.

#### 3.21 Visual hierarchy is too uniform

Cards, bordered surfaces, eyebrow labels, and large headings appear across almost every context. Repetition reduces the distinction between marketing, transaction, and learning modes.

What to do:

- Define three related but distinct page modes:
  - Discovery: editorial imagery and comparison.
  - Transaction: compact, reassuring, precise.
  - Learning: focused, low-distraction, progress-led.
- Reduce decorative eyebrows outside marketing pages.
- Use cards only when grouping or interaction warrants a card.
- Use whitespace and typography before adding borders and shadows.
- Establish a consistent content width per page mode.

#### 3.22 CSS and UI architecture are becoming hard to govern

`globals.css` is over 2,000 lines and covers status pages, marketing, auth, profile, learning, commerce, notifications, extension requests, and certificate verification. This raises regression risk and encourages one-off styles.

What to do:

- Keep tokens global.
- Split feature styles into maintainable modules or clearly scoped layers.
- Create shared primitives for button, field, status message, card, shell, page header, empty state, and skeleton.
- Remove inline layout styles where reusable classes are appropriate.
- Add a storefront component gallery or Storybook-like route using multiple themes and content lengths.

## 4. Recommended information architecture

### Public

- Home
- Explore
  - All courses
  - Categories
  - Bundles, only when present
- Course detail
- Category detail
- Bundle detail
- Platform plans, only when available
- Certificate verification
- Sign in
- Create account

### Signed-in student

- My learning
  - Continue learning
  - In progress
  - Not started
  - Completed
  - Expired
- Course player
- Explore
- Cart/checkout, when commerce is enabled
- Account
  - Profile
  - Certificates
  - Orders
  - Notifications
  - Sign out

The home page should become state-aware:

- Guest: marketing and discovery.
- Signed-in student with active learning: “Continue learning” first, then recommendations/catalog.
- Signed-in student with no enrollments: onboarding and discovery.

## 5. Page-by-page redesign brief

### Home

Keep:

- Tenant branding.
- Admin-configurable hero.
- Configurable section order and visibility.
- Real catalog and instructor data.

Change:

- Make CTA destinations robust when a target section is disabled or empty.
- Do not link to `#instructors` if that section has no instructors.
- Limit featured courses rather than rendering the entire catalog.
- Add state-aware “Continue learning” for signed-in students.
- Allow admins to choose featured courses/categories rather than relying only on catalog order.
- Make announcement destination configurable.
- Use one shared footer and shell.

### Explore/catalog

- Add search, URL-backed filters, sort, result count, and useful empty states.
- Distinguish content types rather than stacking all entity types sequentially.
- Add owned/progress states directly to cards.
- Consider a category landing pattern for tenants with deep catalogs.

### Course detail

- Reorganize around decision questions: relevance, outcomes, effort, access, instructor, prerequisites.
- Make state-aware action the strongest element.
- Add a sticky mobile action.
- Move upsells below educational value and access explanation.

### Bundle/category detail

- Explain the value of the collection.
- Show included courses with owned/in-progress states.
- Indicate duplicates the student already owns.
- Explain whether access is permanent, expiring, or fixed-date.
- Compare standalone versus collection price only with accurate server-calculated values.

### Pricing

- Do not show the route unless platform plans exist.
- Compare plan terms in a scannable way.
- Clarify that fixed-duration access is not auto-renewing.
- Show current coverage for signed-in users.
- Avoid repeating a full `BuyBox` inside every card if it creates excessive nested UI.

### Cart

- Include item type and thumbnail where useful.
- Explain duplicate/covered access before checkout.
- Confirm coupon application with exact eligible items.
- Add “Continue browsing.”
- Preserve coupon state after cart updates only if still valid.
- Make removal undoable for a short period.

### Checkout

- Display confirmed final total.
- Explain payment method and access activation.
- Use explicit order review.
- Show progress only if checkout becomes multi-step.
- Prevent duplicate submissions and provide a stable processing state.
- Provide a recovery path when gateway processing fails.

### Success

- Confirm what was purchased, not only a transaction reference.
- Offer the most relevant next course.
- Explain where the receipt/order can be found.
- Avoid relying on the celebration emoji as the status indicator.

### My learning

- Lead with continue action.
- Group by learning state.
- Show concrete expiry dates.
- Improve locked-course explanations.
- Add recent activity and last-visited lesson when supported.

### Course player

- Add resume, previous/next, position, mobile curriculum, and completion continuity.
- Keep commerce navigation visually subordinate while learning.
- Consider a focused player header with course title, progress, curriculum toggle, and account access.

### Certificates

- Add certificate thumbnail/preview where feasible.
- Explain generating, issued, failed, and revoked states.
- Use “Open certificate” rather than “Download PDF” if the URL may open in-browser.
- Add copy/share verification link.

### Orders

- Label references as receipt/order references rather than showing raw IDs without context.
- Add accessible item details and access links.
- Clarify partial refunds.
- Offer receipt download only when a real receipt artifact exists.

### Profile

- Bring it into the account shell.
- Separate identity, contact, and additional registration information.
- Warn before changing a login identifier.
- Show save state and unsaved changes.
- Support removing/replacing uploaded files.

### Certificate verification

- Keep it public and simple.
- Add tenant identity and an explanation of what verification proves.
- Make valid/revoked/not-found visually and semantically distinct.
- Allow easy serial correction without returning to another route.

## 6. Admin website builder improvements

The storefront cannot become consistently good if admins can configure it only through a long settings form and an approximate preview.

### Required changes

- Use the real storefront renderer in preview, ideally inside a responsive preview frame.
- Add desktop/tablet/mobile preview widths.
- Add visible section reordering through drag handles with keyboard alternatives.
- Show section completeness and warnings:
  - CTA targets a hidden/empty section.
  - Hero has no useful action.
  - Text contrast fails.
  - Testimonial has no attribution.
  - Course section is enabled but no courses are published.
- Let admins select featured courses and categories.
- Add footer controls.
- Add SEO title/description/social image controls if product scope permits.
- Add preview and publish concepts if draft configuration is introduced.
- Add “Reset section to default,” not only global destructive reset.
- Explain the difference between layout, card style, and button style through real previews.

### Do not give admins control over

- Keyboard focus visibility.
- Error/success semantics.
- Minimum touch target size.
- Checkout total presentation.
- Payment/security wording that must remain accurate.
- Required legal/compliance content.
- Core learning controls.

## 7. Theme-system extensions

Before implementing the redesign, extend the admin-controlled theme with semantic and structural tokens rather than adding component-specific hardcoded values.

Recommended additions:

- `contentWidth`: compact, standard, wide.
- `density`: comfortable, compact.
- `imageStyle`: square, rounded, editorial.
- `headerStyle`: centered, split, compact.
- Semantic colors:
  - success.
  - warning.
  - danger.
  - info.
- Focus ring color and offset, derived safely.
- Surface elevation levels rather than one card shadow.

Avoid allowing arbitrary per-component colors. That produces inconsistency and inaccessible combinations.

## 8. Measurement plan

Instrument the student journey before and after redesign.

### Discovery

- Home-to-course-detail click-through.
- Search usage.
- Filter usage.
- Course-detail view to enrollment/purchase intent.

### Commerce

- Add-to-cart rate.
- Cart abandonment.
- Checkout failure by reason.
- Coupon failure rate.
- Purchase completion.
- Duplicate/covered item prevention.

### Learning

- Enrollment to first lesson.
- Course resume rate.
- Section completion.
- Quiz start, submit, pass, and abandonment.
- Course completion.
- Certificate issue/open rate.

### Quality

- Page load and interaction performance.
- Frontend error rate.
- Accessibility defects.
- Mobile versus desktop conversion and completion.
- Support requests by journey.

Do not collect more personal data than needed. Scope analytics by tenant and respect platform privacy requirements.

## 9. Delivery roadmap

### Phase 0 — Baseline and safety

Estimated scope: 2–4 engineering days

- Fix lint errors.
- Add shared focus-visible styles.
- Add reduced-motion handling.
- Fix preview fictional data.
- Use configured footer copy in every shell.
- Fix checkout final-total visibility.
- Add basic error retry and live-region behavior.

Exit criteria:

- Lint and build pass.
- Keyboard completion of sign-in, course selection, cart, checkout, and first lesson.
- Checkout always shows the exact charged total.

### Phase 1 — Navigation and shared foundations

Estimated scope: 1–2 weeks

- Consolidate storefront shells.
- Redesign guest and student navigation.
- Add account menu.
- Create shared page-header, state, card, form-message, and skeleton primitives.
- Move profile into account shell.
- Establish semantic status tokens.
- Add mobile navigation behavior.

Exit criteria:

- Every page communicates location and next action.
- Header remains usable with long tenant/student names at 320 px.
- No tenant page bypasses the theme shell.

### Phase 2 — Discovery and decision journey

Estimated scope: 2–3 weeks, depending on API work

- Redesign home featured content.
- Add catalog search/filter/sort.
- Create state-aware cards.
- Redesign course, category, bundle, and pricing pages.
- Add sticky mobile purchase action.
- Preserve intent through signup.

Exit criteria:

- A new visitor can find and compare suitable content without scanning the entire catalog.
- Owned and purchasable content are immediately distinguishable.
- Course access terms and prerequisites are clear before purchase.

### Phase 3 — Learning journey

Estimated scope: 2–3 weeks

- Redesign My Learning.
- Add resume/last activity.
- Add previous/next lesson navigation.
- Improve mobile curriculum.
- Improve progress saving.
- Redesign quiz attempt and result states.
- Improve certificate handoff.

Exit criteria:

- A returning student reaches the next useful lesson in one action.
- Locked content always explains the unlock requirement.
- Quiz submission clearly warns about unanswered questions and grading status.

### Phase 4 — Builder fidelity, accessibility, and optimization

Estimated scope: 2 weeks

- Real responsive storefront preview.
- Contrast checks.
- Section validation.
- Featured-content selection.
- Footer controls.
- RTL/localization groundwork.
- Accessibility audit against WCAG 2.2 AA.
- Performance and analytics review.

Exit criteria:

- Preview and published storefront have high visual/content fidelity.
- Critical flows pass automated and manual accessibility checks.
- Core journey metrics are available by tenant.

## 10. Acceptance checklist

### Global

- [ ] One shared tenant shell applies theme, header, footer, and responsive behavior.
- [ ] All user-visible tenant marketing copy comes from admin configuration or real LMS data.
- [ ] All interactive elements have visible keyboard focus.
- [ ] Reduced motion is respected.
- [ ] Empty, loading, error, and success states are intentional.
- [ ] Long content and RTL do not break layout.
- [ ] Lint and production build pass.

### Discovery

- [ ] Catalog supports search and meaningful filters.
- [ ] Filters are reflected in the URL.
- [ ] Cards clearly distinguish owned, in-progress, free, paid, and unavailable states.
- [ ] Course pages explain access and prerequisites before purchase.

### Commerce

- [ ] Login/signup preserve purchase intent.
- [ ] Cart identifies covered or duplicate access.
- [ ] Checkout shows the exact final charged total.
- [ ] Payment actions prevent duplicate submission.
- [ ] Success page names purchased access and offers a clear learning action.

### Learning

- [ ] My Learning prioritizes continuation.
- [ ] Player resumes the last section.
- [ ] Previous/next navigation exists.
- [ ] Mobile curriculum is easy to open and close.
- [ ] Completion requirements are explicit.
- [ ] Quiz submission handles unanswered questions and pending grading clearly.

### Accessibility

- [ ] Guest-to-learning flow is keyboard operable.
- [ ] Forms expose labels, descriptions, errors, and required state programmatically.
- [ ] Async changes are announced.
- [ ] Status is never communicated by color alone.
- [ ] Theme colors meet WCAG contrast requirements.
- [ ] Touch targets meet minimum sizing.

## 11. Recommended first implementation slice

Do not begin by repainting the home page. Start with the shared experience spine:

1. Consolidate shell/header/footer behavior.
2. Introduce guest versus student navigation.
3. Add accessible focus, state, and responsive primitives.
4. Fix checkout amount clarity.
5. Redesign course cards and course detail state hierarchy.
6. Redesign My Learning and course-player continuation.
7. Upgrade the admin preview to render the same components.

This order addresses the reasons the product feels fragmented. A visual refresh without these structural changes would make the storefront prettier while preserving the underlying confusion.
