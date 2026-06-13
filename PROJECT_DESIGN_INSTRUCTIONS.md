# Backend Project Design Instructions

## Backend Type

The backend application must work as a REST API only.

The project must not include a view layer such as EJS, server-rendered pages, or static frontend assets. All responses from the backend should be JSON responses.

## Main Architecture

The backend should follow MSC Design : Model Service Controller

## Routes (controllers)

Routes or controllers are the HTTP request and response layer.
Each route/controller file should belong to a specific application module.


Each route file should:

- Define the endpoints for its module.
- Call exported service functions to perform operations.
- Return JSON responses.

Routes should not contain business logic or direct database operations.

## Services

Services contain business logic only.

Each service file should belong to a specific application module.

Example:

```txt
services/studentService.js
services/courseService.js
services/quizService.js
```

Service functions should:

- Receive data from route handlers.
- Apply business rules and validations.
- Call exported model functions when database operations are needed.
- Return operation results back to routes.

Services should not directly define MongoDB schemas it only calls exported functions from models when needed to implement a feature.

## Models

The `models` directory should contain files for the application modules.

Each model file should contain:

- The MongoDB/Mongoose schema for that module.
- The Mongoose model.
-exported database operation functions for that schema.


The application files should be written in a functional programming style .

Models should be reusable and decoupled from routes and services.

## JavaScript Code Standards

The codebase should follow normal JavaScript standards:

- Use `const` by default.
- Use `let` only when reassignment is required.
- Do not use `var` in project source code.
- Keep files module-focused and readable.
- Avoid unnecessary abstraction.
- Avoid adding layers that do not have a clear purpose.
- Keep route, service, and model responsibilities separate.

## Responsibility Flow

The expected request flow is:

```txt
HTTP Request
  -> routes/moduleRoutes.js
  -> services/moduleService.js
  -> models/module.js
  -> MongoDB
```

The response flow is:

```txt
MongoDB
  -> models/module.js
  -> services/moduleService.js
  -> routes/moduleRoutes.js
  -> JSON Response
```
