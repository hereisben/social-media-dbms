# Social Media Platform Frontend

## Overview

The frontend provides the user interface for the Social Media
Platform Database System.

It is implemented using React, React Router, Vite, and CSS.
Application data is retrieved and modified through the backend
REST API.

The frontend does not connect directly to PostgreSQL.

## Live Application

The frontend is deployed at https://socialdb.site.

The deployed frontend communicates with the backend at
https://api.socialdb.site/api.

## Technology Stack

| Component          | Technology   |
| ------------------ | ------------ |
| User interface     | React        |
| Routing            | React Router |
| Development server | Vite         |
| Styling            | CSS          |
| HTTP requests      | Fetch API    |
| Testing            | Vitest       |
| Code quality       | ESLint       |
| Hosting            | Vercel       |

## Application Routes

| Route              | Description                    | Access    |
| ------------------ | ------------------------------ | --------- |
| /login             | Account authentication         | Public    |
| /register          | Account registration           | Public    |
| /                  | Home feed                      | Protected |
| /profile/:userId   | User profile and posts         | Protected |
| /posts/:postId     | Post details and engagement    | Protected |
| /search            | User and post search           | Protected |
| /friends           | Friendship management          | Protected |
| /notifications     | Notification management        | Protected |
| /reports           | Community reports              | Protected |
| /settings          | Profile and account management | Protected |

Unknown routes display a not-found page.

Protected routes require an authenticated user.

## Project Structure

```text
frontend/
├── src/
│   ├── api/
│   ├── components/
│   │   ├── auth/
│   │   ├── friends/
│   │   ├── layout/
│   │   ├── posts/
│   │   └── ui/
│   ├── context/
│   ├── hooks/
│   ├── layouts/
│   ├── pages/
│   ├── styles/
│   ├── utils/
│   ├── App.jsx
│   └── main.jsx
├── tests/
├── .env.example
├── package.json
├── package-lock.json
├── vercel.json
└── vite.config.js
```

| Directory  | Purpose                              |
| ---------- | ------------------------------------ |
| api        | REST API client and endpoint wrappers |
| components | Reusable interface components        |
| context    | Authentication and session state     |
| hooks      | Shared application logic             |
| layouts    | Public and authenticated layouts     |
| pages      | Application pages                    |
| styles     | Shared and feature-specific CSS      |
| utils      | Validation and helper functions      |
| tests      | Automated frontend tests             |

## Getting Started

### 1. Start the Backend

Follow the database and backend setup instructions in the
[root README](../README.md).

The default backend URL is:

```text
http://localhost:5000
```

### 2. Install Dependencies

From the frontend directory:

```bash
npm ci
```

### 3. Configure Environment Variables

Create a local environment file:

```bash
cp .env.example .env.local
```

The default configuration is:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api
```

Do not overwrite an existing configuration unless necessary.

The API base URL must include the /api prefix.

### 4. Start the Development Server

```bash
npm run dev -- --host localhost --port 5173 --strictPort
```

Open:

```text
http://localhost:5173
```

Keep the backend server running while using the frontend.

## Authentication

The frontend uses JSON Web Tokens returned by the registration
and login endpoints.

The authentication token is stored in browser session storage.
The API client includes the token in authenticated requests
using the Authorization header.

The authentication provider verifies the current session through
the authenticated user endpoint.

Protected routes redirect unauthenticated users to the login page.
Logging out removes the stored authentication token.

Authorization and resource ownership are enforced by the backend.

## API Integration

The API client provides shared request handling for the following
backend modules:

- Authentication
- Users
- Posts
- Comments
- Likes
- Friendships
- Notifications
- Reports

Endpoint wrappers are organized in the src/api directory.

See the [REST API Reference](../docs/API.md) for endpoint
parameters, response structures, and authorization requirements.

## Testing

### Run ESLint

```bash
npm run lint
```

### Run Automated Tests

```bash
npm test
```

### Run API Wrapper Tests

```bash
npm run test:api
```

### Run Tests in Watch Mode

```bash
npm run test:watch
```

The automated frontend tests cover API wrappers, request handling,
authentication redirects, session validation, registration
validation, post utilities, and feed pagination.

| Test file                  | Tests |
| -------------------------- | ----: |
| api.test.js                |    51 |
| authRedirect.test.js       |    28 |
| client.test.js             |    34 |
| feedUtils.test.js          |    62 |
| postUtils.test.js          |    46 |
| registerValidation.test.js |    40 |
| sessionValidation.test.js  |    36 |
| Total                      |   297 |

The final frontend regression passed all 297 tests across seven
test files.

Browser integration checks were also performed against the
backend and PostgreSQL test database.

## Production Build

Generate the frontend build:

```bash
npm run build
```

Preview the generated build:

```bash
npm run preview
```

The build output is located in the dist directory.

The backend must remain available at the configured API base URL.
If the preview server uses a different origin, update the backend
CORS configuration accordingly.

## Vercel Deployment

The frontend is deployed as a Vite application on Vercel.

| Setting | Value |
| ------- | ----- |
| Project | socialdb |
| Root directory | frontend |
| Install command | npm ci |
| Build command | npm run build |
| Output directory | dist |

Configure the production API base URL:

```dotenv
VITE_API_BASE_URL=https://api.socialdb.site/api
```

The variable is public configuration and is included in the
frontend build. Changes require a new deployment.

The vercel.json file provides a single-page application rewrite
to index.html so that React Router handles direct navigation
and page refresh.

The backend CORS configuration must include the deployed
frontend origin.

Production frontend integration passed 10 smoke checks covering
HTTPS, application loading, API connectivity, authentication
protection, and route handling.

A separate production API smoke test passed 16 functional
and cleanup checks.

See the [root README](../README.md) for the complete cloud
architecture and deployment verification results.

## Current Limitations

- Authentication tokens are stored in browser session storage.
- Notification counts use periodic requests rather than WebSocket
  connections.
- The home feed supports inline likes and expandable comments
  with direct comment submission.
- Comment editing, deletion, and liker lists are available
  on the post details page.
- The current account email is not returned by the authenticated
  profile endpoint.
- Some collection endpoints do not support pagination.
- Comprehensive browser compatibility and large-scale performance
  testing have not been performed.

This frontend is intended for academic demonstration and local
development. The hosted application depends on free-tier backend
and database services, which may introduce availability and
cold-start limitations.
