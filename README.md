# Pairwise collaborative editor

Pairwise is a React/Vite frontend with a Spring Boot API and PostgreSQL database. InsForge is no longer used. The API provides password authentication, workspace data and permissions, invitations, chat, and WebSocket collaboration.

## Requirements

- Node.js and npm
- Java 21 or later
- Maven 3.9 or later
- PostgreSQL 17 or later (or Docker Compose)

## Run locally

1. Start PostgreSQL from the `backend` folder with `docker compose -f compose.yml up -d`, or use a local PostgreSQL server.
2. Start PostgreSQL and the API from the project root with `docker compose -f backend/compose.yml up --build`. Flyway creates the application tables on first start. If Maven is installed locally, `cd backend; mvn spring-boot:run` works too.
3. In the project root, copy `.env.example` to `.env.local` and run `npm install` followed by `npm run dev`.
4. Open `http://localhost:5173`.

The browser calls `http://localhost:8080` by default. Set `VITE_API_URL` in `.env.local` if the API runs elsewhere. Backend database and JWT settings can be changed with the environment variables in `backend/.env.example`.

## Backend notes

- API routes are under `/api`; bearer tokens are JWTs issued at signup and login.
- WebSocket collaboration uses `/ws?workspaceId=<uuid>&token=<jwt>`.
- Workspace authorization is checked in the API for every workspace operation.
- Invitation creation returns a shareable link. Email delivery needs SMTP configuration and is not currently wired into the invite endpoint.
- Social login and email verification are not currently implemented in the Spring Boot backend. Signup activates the account immediately.
- Existing InsForge hosted data is not copied automatically. The new schema is separate and starts empty; export/import is needed if you want to preserve accounts and workspace data.

## Configuration

Do not commit `.env.local` or production secrets. Set a unique `JWT_SECRET`, database credentials, and `FRONTEND_URL` for deployment. Update the CORS origin list in `backend/src/main/java/com/pairwise/api/WebConfig.java` for the deployed frontend domain.

## Running code

The workspace Run button supports C, C++, Java, JavaScript, and Python. The Spring Boot API submits source code and optional standard input to the hosted Judge0 CE runner (https://ce.judge0.com) with execution time, memory, and network limits. Source code and input leave this application and are processed by Judge0. Configure another compatible Judge0 endpoint with the backend EXECUTION_URL environment variable. The workspace must be running with an active backend connection to execute code.
