# SEBAYT

SEBAYT is a multi-tenant LMS builder: a platform where creators can launch and manage their own learning management systems, and students can access each LMS through a tenant-specific storefront.

The project is organized as a monorepo with a Node/Express API, an admin console, a student storefront, API documentation, and AI experiments for education workflows.

## Project Structure

| Path | Purpose |
| --- | --- |
| `Backend/` | Express + MongoDB REST API for admins, students, tenants, courses, commerce, certificates, quizzes, and media. |
| `frontend/` | Next.js admin console for LMS creators and moderators. |
| `client-frontend/` | Next.js student-facing tenant storefront. Tenant is resolved from the request host/subdomain. |
| `student-api-docs/` | Student, commerce, enrollment, notification, and related admin API docs. |
| `AI/` | AI modules for educational question generation, Bloom classification, and video RAG. |
| `db_design` | Authoritative database and feature design reference. |
| `PROJECT_DESIGN_INSTRUCTIONS.md` | Backend architecture and implementation rules. |
| `business-decisions.md` | Product and behavior decisions captured during development. |

## Tech Stack

- Backend: Node.js, Express, MongoDB, Mongoose, JWT auth
- Admin frontend: Next.js 16, React 19, Tailwind CSS 4
- Student storefront: Next.js 16, React 19, Tailwind CSS 4
- Testing: backend tests use `supertest` and `mongodb-memory-server`
- Media/certificates: local uploads, `sharp`, `pdf-lib`, QR code generation

## AI Features

SEBAYT includes an AI layer focused on assessment creation, learning-outcome alignment, grading support, and student help inside course content.

### GraphRAG Question Generation

Located in `AI/GraphRAG-Edu-Suite/`, this module generates course-grounded assessment content from uploaded learning materials.

- Builds a knowledge graph from PDF lecture content using Neo4j.
- Generates MCQs and essay prompts with local Ollama models.
- Targets Bloom's Taxonomy coverage across cognitive levels.
- Uses a dual-model flow: one model generates content, another validates it.
- Scores generated questions for groundedness, hallucination rate, and overall quality.
- Filters low-quality questions before they are used.

This is designed to help instructors turn course resources into usable quiz banks while keeping the output tied to source material.

### Bloom's Taxonomy Classification

Located in `AI/Classification-Questions-into-Bloom-s-levels/`, this tool classifies questions into Bloom's six cognitive levels.

- Supports single-question classification and PDF question extraction.
- Works with English and Arabic questions.
- Uses Qwen3 4B through Ollama.
- Exports classification results for review.
- Aligns with the platform's standardized learning outcomes.

The main platform already seeds Bloom-based learning outcomes and uses them for quiz metadata and per-outcome student feedback.

### Video RAG Assistant

Located in `AI/multimodal-video-rag/`, this module explores AI support for lecture videos.

- Splits videos into searchable clips.
- Extracts frames and audio.
- Uses speech transcription, vision-language captions, embeddings, and FAISS vector search.
- Retrieves relevant video moments for student questions.
- Generates answers grounded in the matched clips.
- Includes hallucination-rate checks for generated answers.

This supports the product direction of giving every lecture a contextual assistant that can answer from the video's transcript and visual content.

### Essay Grading Workflow

The backend has a dedicated essay grading integration point at `Backend/services/essayGradingService.js`.

- MCQ answers can be scored automatically.
- Essay answers are held as pending until graded.
- Admins can manually grade or override essay scores from the grading dashboard.
- The service boundary is ready for an external AI grader to score essay answers using the question's reference answer and grading rubric.
- Student quiz results include per-learning-outcome feedback and essay grading status.

This keeps grading behavior reliable today while leaving a clear place to connect the AI grader.

## Applications

### Backend API

The backend exposes all routes under `/api` and defaults to port `3001`.

```bash
cd Backend
npm install
npm start
```

Useful scripts:

```bash
npm start          # run the API server
npm run seed       # run seeders
npm run db:reset   # flush and reseed
npm run notify:expiry
```

### Admin Console

The admin console is where platform users create LMS instances, manage courses, configure websites, enroll students, review transactions, build certificates, and manage tenant settings.

```bash
cd frontend
npm install
npm run dev
```

Default URL: `http://localhost:3000`

### Student Storefront

The student storefront renders public and authenticated pages for each LMS tenant. Tenant resolution is host-based:

```text
myschool.localhost     -> tenant "myschool"
learn.example.com      -> tenant "learn.example.com"
localhost              -> platform root placeholder
```

```bash
cd client-frontend
npm install
npm run dev
```

Default URL: `http://localhost:3002`

Example tenant URL: `http://myschool.localhost:3002`

## Environment Variables

Create `.env` or `.env.local` files as needed. Most local defaults are already defined in code.

### Backend

```bash
PORT=3001
MONGODB_URI=mongodb://127.0.0.1:27017/sebayt
CLIENT_ORIGIN=*
JSON_BODY_LIMIT=50mb

AUTH_TOKEN_SECRET=replace-me
STUDENT_TOKEN_SECRET=replace-me
CONTENT_URL_SECRET=replace-me
CREDENTIAL_ENCRYPTION_KEY=64_hex_characters

STOREFRONT_PROTOCOL=http
STOREFRONT_BASE_DOMAIN=localhost:3002
DOMAIN_VERIFY_SANDBOX=true
PAYMENT_SANDBOX_MODE=true
```

### Frontends

```bash
NEXT_PUBLIC_API_URL=http://localhost:3001/api
NEXT_PUBLIC_LMS_BASE_DOMAIN=localhost
NEXT_PUBLIC_LMS_STOREFRONT_PROTOCOL=http
NEXT_PUBLIC_LMS_STOREFRONT_PORT=3002
```

`client-frontend/` defaults to `http://localhost:3001/api` and `localhost` if these values are not provided.

## Running Locally

Start the three apps in separate terminals:

```bash
cd Backend && npm start
cd frontend && npm run dev
cd client-frontend && npm run dev
```

Local ports:

| Service | Port |
| --- | --- |
| Backend API | `3001` |
| Admin console | `3000` |
| Student storefront | `3002` |

MongoDB should be running locally unless `MONGODB_URI` points somewhere else.

## Testing

There is no top-level test script. Backend tests are run directly with Node.

```bash
cd Backend
node tests/registrationValidator.test.js
node tests/checkout.test.js
node tests/studentPortal.test.js
```

Some tests use `mongodb-memory-server`; others may expect a reachable MongoDB URI. Check each test file before running broad suites.

Frontend linting:

```bash
cd frontend && npm run lint
cd client-frontend && npm run lint
```

## API Notes

The backend follows a standard JSON envelope:

```json
{
  "success": true,
  "message": "Operation completed",
  "data": {}
}
```

Admin routes are generally under `/api/<resource>`.

Student storefront routes are domain-scoped:

```text
/api/lms/:domain/register
/api/lms/:domain/login
/api/lms/:domain/courses
/api/lms/:domain/me/notifications
```

See `student-api-docs/README.md` for student, commerce, enrollment, and notification endpoint documentation.

## Development Conventions

- Treat `db_design` as the source of truth for schema and feature intent.
- Backend code follows `routes -> services -> models`.
- Routes should stay thin; business logic belongs in services.
- Keep all tenant-scoped behavior tied to `LMS_ID` or `/api/lms/:domain`.
- Admin and student authentication are separate:
  - Admin JWT: `AUTH_TOKEN_SECRET`
  - Student JWT: `STUDENT_TOKEN_SECRET`
- The student storefront theme is controlled by each LMS admin through website settings. Storefront components should consume theme tokens instead of hardcoding visual choices.

## Documentation

- `student-api-docs/README.md` - student and commerce API overview
- `PROJECT_DESIGN_INSTRUCTIONS.md` - backend architecture rules
- `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` - AI coding-agent guidance
- `business-decisions.md` - product decisions and tradeoffs
- `implementation_plan.md` - implementation planning notes

## Current Scope

Implemented areas include:

- Multi-LMS creation and switching
- Admin signup/signin and role-based access
- Course, category, instructor, bundle, media, quiz, and certificate management
- Dynamic student registration fields
- Student signup/login/profile flows
- Course learning, progress tracking, quizzes, and certificate issuance
- Monetization plans, coupons, checkout, enrollments, transactions, and extension requests
- Tenant storefront theming and domain-based resolution
