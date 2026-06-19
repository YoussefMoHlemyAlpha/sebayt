# Student Notifications

In-app notification center for the authenticated student (Feature 9 — Decisions
41–43). All endpoints are domain-scoped and require a valid student Bearer token
(`Authorization: Bearer <token>`); each is scoped to the token's `{ sub, lmsId }`.

A notification is serialized as:

```json
{
  "id": "…",
  "audience": "student",
  "lmsId": "…",
  "channel": "in_app",
  "type": "receipt",
  "title": "Order confirmed",
  "message": "Your order of 1 item for USD 20 is confirmed.",
  "data": { "link": "/orders", "...": "..." },
  "link": "/orders",
  "read": false,
  "readAt": null,
  "createdAt": "2026-06-19T12:00:00.000Z"
}
```

`link` is a deep-link path the storefront navigates to (e.g. `/orders`,
`/learn/:courseId`, `/certificates`).

Student-facing `type` values: `receipt`, `refund`, `payment_failed`,
`access_expiring`, `access_expired`, `extension_reviewed`, `manual_enrollment`,
`essay_graded`, `score_overridden`, `certificate_issued`, `certificate_revoked`,
`info`.

## GET `/api/lms/:domain/me/notifications`

Returns the student's 50 most recent notifications (newest first).

## GET `/api/lms/:domain/me/notifications/unread-count`

Returns `{ "count": <number> }` — unread notifications for this student in this LMS.

## POST `/api/lms/:domain/me/notifications/:id/read`

Marks one notification read (sets `read: true`, `readAt`). 404 if it isn't the
student's notification.

## POST `/api/lms/:domain/me/notifications/read-all`

Marks all of the student's unread notifications read. Returns `{ "updated": <number> }`.

## DELETE `/api/lms/:domain/me/notifications/:id`

Dismisses (deletes) one notification. Returns `{ "dismissed": true }`. 404 if it
isn't the student's notification.

---

> Notifications are emitted by the backend services that own each action
> (checkout, refund, extension review, manual enrollment, essay grading,
> certificate issuance/revocation). Time-based "access expiring/expired" nudges
> are emitted by a deferred-scheduler job (`npm run notify:expiry`), deduped to
> one per enrollment per state. Email delivery is deferred; the model is
> channel-ready (`channel: "in_app"` today).
