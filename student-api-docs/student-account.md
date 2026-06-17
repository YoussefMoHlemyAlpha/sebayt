# Student Account Endpoints

These endpoints manage student registration, authentication, and profile management, scoped by the LMS domain.

## GET `/api/lms/:domain/registration-fields`
- **Description:** Retrieve active registration fields configured for the specified LMS domain.
- **Auth Requirement:** None.
- **Request Body:** None.
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": [
      {
        "fieldName": "Full Name",
        "fieldType": "Text",
        "multiFields": [],
        "required": true,
        "description": "Your full name",
        "uniqueKey": "full_name",
        "validation": { "MinCharacterCount": 2, "MaxCharacterCount": 100 }
      }
    ]
  }
  ```
  **Status Code:** 200 OK.
- **Error Responses:** 
  - `400 Bad Request`: Domain is missing.
  - `404 Not Found`: LMS not found for the provided domain.
- **Side Effects:** None.
- **Mongoose Models:** Reads `LmsConfiguration`.

## POST `/api/lms/:domain/register`
- **Description:** Register a new student for the specified LMS domain.
- **Auth Requirement:** None.
- **Request Body:** 
  - `email` (String, required): Valid email address.
  - `password` (String, required): Minimum 8 characters.
  - `phone_number` (String, optional)
  - `name` (String, optional)
  - `additional_fields` (Array|Object, optional): Custom registration fields map `unique_key` -> `Value` validated against `registration_settings`.
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": {
      "token": "jwt.token.here",
      "student": {
        "id": "...",
        "lmsId": "...",
        "email": "student@example.com",
        "name": "...",
        "additionalFields": []
      }
    }
  }
  ```
  **Status Code:** 201 Created.
- **Error Responses:**
  - `400 Bad Request`: Missing required credentials, password too short, or validation failure on `additional_fields`. Will include `validationErrors` array if validation failed.
  - `404 Not Found`: LMS not found.
  - `409 Conflict`: A student with this email already exists in this LMS.
- **Side Effects:** Hashes password via bcrypt, writes to DB.
- **Mongoose Models:** Reads `LmsConfiguration`, `Student`. Writes `Student`.

## POST `/api/lms/:domain/login`
- **Description:** Authenticate an existing student via email or phone.
- **Auth Requirement:** None.
- **Request Body:** 
  - `email` or `phone_number` or `identifier` (String, required): Student login handle.
  - `password` (String, required): Student password.
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": {
      "token": "jwt.token.here",
      "student": { ... }
    }
  }
  ```
  **Status Code:** 200 OK.
- **Error Responses:**
  - `400 Bad Request`: Missing credentials.
  - `401 Unauthorized`: Invalid credentials (uniform response to prevent enumeration).
  - `404 Not Found`: LMS not found.
- **Side Effects:** Issues JWT session token (TTL: 7d).
- **Mongoose Models:** Reads `LmsConfiguration`, `Student`.

## PATCH `/api/lms/:domain/students/me`
- **Description:** Update the profile information for the authenticated student.
- **Auth Requirement:** Student JWT Auth.
- **Request Body:** 
  - `email` (String, optional)
  - `phone_number` (String, optional)
  - `name` (String, optional)
  - `additional_fields` (Array, optional): Updates mapped to `registration_settings`. Evaluated with `partial: true` (only validates submitted fields, skips missing required fields).
- **Response Shape (Success):** 
  ```json
  {
    "success": true,
    "data": {
      "id": "...",
      "name": "Updated Name",
      "email": "updated@example.com",
      "additionalFields": [...]
    }
  }
  ```
  **Status Code:** 200 OK.
- **Error Responses:**
  - `400 Bad Request`: No fields to update, or validation failure on `additional_fields` (returns `validationErrors`).
  - `401 Unauthorized`: Missing or invalid token.
  - `403 Forbidden`: Token LMS ID does not match domain, or student does not belong to LMS.
  - `404 Not Found`: Student or LMS not found.
  - `409 Conflict`: A student with the new email already exists.
- **Side Effects:** Updates student record.
- **Mongoose Models:** Reads `LmsConfiguration`, `Student`. Writes `Student`.
