# Social Media Platform Database System

CS 157A — Introduction to Database Management Systems

San José State University — Fall 2026

## Team Members

- Ben Nguyen
- Khai H Nguyen
- Updesh Sachdeva

## Project Overview

A social networking application designed to demonstrate relational
database design, SQL queries, data integrity, authentication, and
database-driven application development.

The backend uses Node.js, Express, and PostgreSQL. SQL statements
are executed directly through the PostgreSQL driver without an ORM.

The frontend uses React, React Router, and Vite. It communicates
with the backend through REST API requests and provides interfaces
for authentication, user profiles, posts, comments, likes,
friendships, notifications, reports, and account management.

## Live Application

| Component | URL                       |
| --------- | ------------------------- |
| Frontend  | https://socialdb.site     |
| Backend   | https://api.socialdb.site |

The www subdomain permanently redirects to the primary frontend
domain.

The deployed application uses a separate cloud PostgreSQL database.
Create an account through the registration page to access
authenticated functionality.

## Features

- Account registration and authentication
- User profiles and user search
- Account management and password changes
- Post creation, editing, deletion, and search
- Home feed containing posts from all users
- Comments and likes
- Friend requests and mutual friend suggestions
- Notifications and unread notification counts
- Analytical reports

## Technology Stack

| Component        | Technology         |
| ---------------- | ------------------ |
| Database         | PostgreSQL         |
| Backend          | Node.js, Express   |
| Database driver  | pg                 |
| Authentication   | JSON Web Tokens    |
| Password hashing | bcryptjs           |
| Configuration    | dotenv             |
| Development      | nodemon            |
| Frontend         | React              |
| Routing          | React Router       |
| Build tool       | Vite               |
| Frontend testing | Vitest             |
| Version control  | Git, GitHub        |
| Rate limiting    | express-rate-limit |
| Database hosting | Aiven              |
| Backend hosting  | Render             |
| Frontend hosting | Vercel             |
| Domain and DNS   | Namecheap          |

## Repository Structure

```text
social-media-dbms/
├── backend/
│   ├── db/
│   │   └── queries.js
│   ├── middleware/
│   │   └── authMiddleware.js
│   ├── routes/
│   ├── tests/
│   ├── utils/
│   │   └── validation.js
│   ├── .env.example
│   ├── db.js
│   ├── package.json
│   ├── package-lock.json
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── styles/
│   │   └── utils/
│   ├── tests/
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── vercel.json
│   └── README.md
├── docs/
│   └── API.md
├── sql/
│   ├── create_create_create_schema.sql
│   └── initialize_data.sql
├── .gitignore
└── README.md
```

## Database Design

The relational database contains six tables.

| Table         | Purpose                                     |
| ------------- | ------------------------------------------- |
| users         | Account credentials and profile information |
| posts         | User-generated posts                        |
| comments      | Comments associated with posts              |
| likes         | Relationships between users and liked posts |
| friendships   | Friend requests and friendship status       |
| notifications | User-specific activity notifications        |

Primary keys, foreign keys, unique constraints, check constraints,
and indexes are defined in `sql/create_create_create_schema.sql`.

The database enforces the following rules:

- Usernames and email addresses must be unique.
- Posts and comments must contain nonempty content.
- A user can like a post only once.
- A friendship can exist only once between two users.
- Users cannot send friend requests to themselves.
- Friendship statuses are pending, accepted, or declined.
- Deleting an account cascades to dependent records.
- Deleting a post cascades to its comments and likes.

The SQL query layer contains 42 parameterized statements organized
by application module.

## Getting Started

### Prerequisites

Install the following software:

- Git
- Node.js and npm
- PostgreSQL Server
- pgAdmin 4 or the PostgreSQL command-line client

Verified development versions:

| Software | Version |
| -------- | ------- |
| Node.js  | 20.19.0 |
| npm      | 10.8.2  |

Make sure the PostgreSQL server is running before continuing.

### 1. Clone the Repository

```bash
git clone https://github.com/hereisben/social-media-dbms.git
cd social-media-dbms
```

### 2. Create the PostgreSQL Role and Databases

Open pgAdmin or connect to PostgreSQL using an administrative account.

Connect to the default `postgres` database.

Create a dedicated application role:

```sql
CREATE ROLE social_media_app
WITH LOGIN PASSWORD 'replace_with_your_database_password';
```

Replace the example password with your own password.

Create the application database:

```sql
CREATE DATABASE social_media_db
OWNER social_media_app;
```

Create a separate database for automated testing:

```sql
CREATE DATABASE social_media_test
OWNER social_media_app;
```

Execute the database creation statements separately with auto-commit
enabled.

If the role or databases already exist, skip the corresponding
creation statements.

The application role does not require PostgreSQL superuser privileges.

### 3. Initialize the Databases

The following SQL files are included:

- `sql/create_create_create_schema.sql`
- `sql/initialize_data.sql`

Run the schema file first, followed by the seed file.

**Warning:** The schema script drops and recreates existing application
tables. Running it against an existing database will delete data.
Use these initialization steps only for new databases or intentional
database resets.

The seed script should be executed against a freshly initialized
schema. It uses fixed references to seeded record IDs.

#### Option A: pgAdmin

1. Connect to `social_media_db` as `social_media_app`.
2. Open the Query Tool.
3. Open and execute `sql/create_create_create_schema.sql`.
4. Open and execute `sql/initialize_data.sql`.
5. Repeat these steps for `social_media_test`.

Make sure the application role owns the database objects or has
the necessary permissions to access them.

#### Option B: PostgreSQL Command Line

Run these commands from the repository root if `psql` is available.

Initialize the application database:

```bash
psql -h localhost -p 5432 -U social_media_app -d social_media_db -v ON_ERROR_STOP=1 -f sql/create_create_create_schema.sql

psql -h localhost -p 5432 -U social_media_app -d social_media_db -v ON_ERROR_STOP=1 -f sql/initialize_data.sql
```

Initialize the test database:

```bash
psql -h localhost -p 5432 -U social_media_app -d social_media_test -v ON_ERROR_STOP=1 -f sql/create_create_create_schema.sql

psql -h localhost -p 5432 -U social_media_app -d social_media_test -v ON_ERROR_STOP=1 -f sql/initialize_data.sql
```

Replace port 5432 if PostgreSQL uses a different port on your machine.

If the terminal cannot locate `psql`, use pgAdmin instead.

#### Verify Seed Data

Execute the following query in each initialized database:

```sql
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL
SELECT 'posts', COUNT(*) FROM posts
UNION ALL
SELECT 'comments', COUNT(*) FROM comments
UNION ALL
SELECT 'likes', COUNT(*) FROM likes
UNION ALL
SELECT 'friendships', COUNT(*) FROM friendships
UNION ALL
SELECT 'notifications', COUNT(*) FROM notifications;
```

Expected counts immediately after initialization:

| Table         | Records |
| ------------- | ------: |
| users         |      20 |
| posts         |      22 |
| comments      |      30 |
| likes         |      40 |
| friendships   |      24 |
| notifications |     108 |

Counts may change as users interact with the application.

### 4. Install Backend Dependencies

From the repository root:

```bash
cd backend
npm ci
```

The package-lock.json file ensures consistent dependency installation.

### 5. Configure Environment Variables

Create a local environment file from the provided template:

```bash
cp .env.example .env
```

Do not overwrite an existing environment file unless you intend
to replace its configuration.

Edit `backend/.env`:

```dotenv
NODE_ENV=development
PORT=5000

DB_HOST=localhost
DB_PORT=5432
DB_NAME=social_media_db
DB_USER=social_media_app
DB_PASSWORD=your_database_password
DB_SSL=false
DB_SSL_CA_PATH=

JWT_SECRET=your_generated_secret

CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173

AUTH_TEST_BASE_URL=http://localhost:5000
```

Replace the database password and JWT secret with valid values.

The JWT secret must contain at least 32 characters.

Generate a random secret using Node.js:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the generated value into `JWT_SECRET`.

The database port must match the local PostgreSQL configuration.
Port 5432 is the standard default, but other ports may be used.

| Variable           | Description                                 |
| ------------------ | ------------------------------------------- |
| NODE_ENV           | Runtime environment                         |
| PORT               | Express server port                         |
| DB_HOST            | PostgreSQL hostname                         |
| DB_PORT            | PostgreSQL port                             |
| DB_NAME            | Database name                               |
| DB_USER            | PostgreSQL application role                 |
| DB_PASSWORD        | PostgreSQL role password                    |
| DB_SSL             | Enable PostgreSQL SSL connections           |
| DB_SSL_CA_PATH     | Path to the trusted database CA certificate |
| JWT_SECRET         | Secret used to sign and verify JWTs         |
| CORS_ORIGIN        | Comma-separated permitted browser origins   |
| AUTH_TEST_BASE_URL | Backend URL used by HTTP integration tests  |

The `.env` file is excluded from Git.

Never commit database passwords, JWT secrets, or authentication tokens.

### 6. Start the Backend

From the backend directory:

```bash
npm run dev
```

Alternatively, start without nodemon:

```bash
npm start
```

Default server URL:

```text
http://localhost:5000
```

Verify the server:

```bash
curl http://localhost:5000/
```

Expected response:

```json
{
  "message": "Social Media API is running"
}
```

Verify the database connection:

```bash
curl http://localhost:5000/api/db-test
```

The response includes the database name, database user, and current
database time.

The database diagnostic endpoint is disabled when
`NODE_ENV=production`.

### 7. Install Frontend Dependencies

Open a separate terminal from the repository root.

```bash
cd frontend
npm ci
```

### 8. Configure the Frontend

Create a local environment file:

```bash
cp .env.example .env.local
```

If the file already exists, keep its current configuration.

The frontend environment file contains:

```dotenv
VITE_API_BASE_URL=http://localhost:5000/api
```

Update this value if the backend uses a different hostname or port.

The frontend environment file must not contain database credentials
or JWT secrets.

### 9. Start the Frontend

Keep the backend server running and execute the following command
from the frontend directory:

```bash
npm run dev -- --host localhost --port 5173 --strictPort
```

Open the application in a web browser:

```text
http://localhost:5173
```

The frontend requires a running backend and a configured
PostgreSQL database.

The frontend origin must be included in the backend CORS
configuration.

See [Frontend Documentation](frontend/README.md) for additional
development and testing instructions.

## Cloud Deployment

The application is deployed using three separate cloud services.

```text
Browser
    |
    | HTTPS
    v
Vercel (React frontend)
    |
    | HTTPS REST API
    v
Render (Node.js and Express)
    |
    | PostgreSQL over SSL/TLS
    v
Aiven (PostgreSQL)
```

### Database Hosting

The cloud database uses PostgreSQL hosted on Aiven.

| Setting                      | Value               |
| ---------------------------- | ------------------- |
| Service                      | socialdb-postgresql |
| Database                     | social_media_db     |
| Application role             | social_media_app    |
| PostgreSQL version           | 18                  |
| Connection pool maximum      | 5                   |
| SSL certificate verification | Enabled             |

The schema and seed scripts are executed against a new database
using an administrative account.

The application role receives connection, schema usage, table
CRUD, and sequence permissions without administrative privileges.

The backend verifies the database certificate using the Aiven
CA certificate. Production database connections require SSL.

Do not execute schema initialization or automated integration
tests against the deployed application database.

### Backend Hosting

The Express backend is hosted on Render.

| Setting           | Value             |
| ----------------- | ----------------- |
| Service           | socialdb-api      |
| Runtime           | Node.js 22.x      |
| Root directory    | backend           |
| Build command     | npm ci --omit=dev |
| Start command     | npm start         |
| Health check path | /                 |
| Instance type     | Free              |

The backend requires the following production environment variables:

```dotenv
NODE_ENV=production
NODE_VERSION=22.x
DB_HOST=your_cloud_database_host
DB_PORT=your_cloud_database_port
DB_NAME=social_media_db
DB_USER=social_media_app
DB_PASSWORD=your_database_password
DB_SSL=true
DB_SSL_CA_PATH=/etc/secrets/ca.pem
JWT_SECRET=your_generated_secret
CORS_ORIGIN=https://socialdb.site,https://www.socialdb.site,https://socialdb.vercel.app
```

The hosting platform provides the server port.

The database CA certificate is configured through Render Secret
Files using the filename ca.pem.

Database credentials and JWT secrets must be configured through
the hosting platform and must not be committed to the repository.

### Frontend Hosting

The React frontend is hosted on Vercel.

| Setting          | Value         |
| ---------------- | ------------- |
| Project          | socialdb      |
| Framework        | Vite          |
| Root directory   | frontend      |
| Install command  | npm ci        |
| Build command    | npm run build |
| Output directory | dist          |
| Plan             | Hobby         |

The production frontend environment variable is:

```dotenv
VITE_API_BASE_URL=https://api.socialdb.site/api
```

The API base URL is public configuration. Database credentials
and JWT secrets must not be included in frontend variables.

The frontend must be rebuilt after changing its environment
configuration.

The vercel.json configuration supports direct navigation and
page refresh for React Router routes.

### Domain Configuration

The custom domain is registered through Namecheap.

| Domain            | Destination                         |
| ----------------- | ----------------------------------- |
| socialdb.site     | Vercel frontend                     |
| www.socialdb.site | Permanent redirect to socialdb.site |
| api.socialdb.site | Render backend                      |

HTTPS certificates are managed by the hosting providers.

DNS records must match the values assigned by Vercel and Render.

### Deployment Verification

Production deployment was verified on December 4, 2026.

| Verification                  | Passed checks |
| ----------------------------- | ------------: |
| Cloud database connection     |         10/10 |
| Render backend smoke test     |           7/7 |
| Frontend integration          |         10/10 |
| Production CRUD smoke test    |         16/16 |
| Database cleanup verification |           7/7 |
| Total                         |         50/50 |

The production checks covered HTTPS, CORS, authentication,
database access, SPA routing, post creation, comments, likes,
friendships, notifications, reporting, and account deletion.

Two temporary accounts were created and removed during the
production CRUD smoke test.

Final SQL verification confirmed that the six table counts
matched the original 244 seed records and that neither temporary
account remained.

These checks are separate from the local backend and frontend
automated test suites.

## Demo Accounts

The seed data includes sample users, posts, comments, likes,
friendships, and notifications.

Seeded users contain placeholder password hashes and cannot
authenticate.

Create new accounts through the registration page or registration
API to demonstrate authenticated functionality.

The registration page is available at:

```text
http://localhost:5173/register
```

Use the application database for manual demonstrations rather than
the automated test database.

### Register a Demo Account

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "demo_alice",
    "email": "demo.alice@example.com",
    "password": "DemoPass123!",
    "bio": "Demo account"
  }'
```

A successful registration returns HTTP 201, user information,
and a JWT.

The example credentials are intended for local demonstrations only.

### Register a Second Demo Account

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "demo_bob",
    "email": "demo.bob@example.com",
    "password": "DemoPass456!",
    "bio": "Second demo account"
  }'
```

Two accounts can be used to demonstrate:

- Sending and accepting friend requests
- Creating posts
- Commenting on another user's post
- Liking and unliking posts
- Receiving and managing notifications

If either account already exists, log in instead of registering again.

### Log In

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "demo_alice",
    "password": "DemoPass123!"
  }'
```

The login response contains a JWT.

### Access the Home Feed

Replace `YOUR_TOKEN` with the token returned by registration or login.

```bash
curl "http://localhost:5000/api/posts?limit=20&offset=0" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

The home feed includes posts from all users, including seeded accounts.

### Browser Demonstration

Use two registered accounts to demonstrate the application.

1. Register or log in to the first account.
2. View the home feed and create a post.
3. Edit the post and open its details page.
4. Log in to the second account.
5. Search for the first account or its post.
6. Like the post and create a comment.
7. Send a friend request to the first account.
8. Log in to the first account and accept the request.
9. View and manage notifications.
10. Open the community reports and account settings pages.

The frontend communicates with the same REST endpoints documented
in the API reference.

## REST API Documentation

The backend implements 40 functional REST endpoints across eight
modules.

| Module         | Endpoints |
| -------------- | --------: |
| Authentication |         3 |
| Users          |         5 |
| Posts          |         7 |
| Comments       |         4 |
| Likes          |         3 |
| Friendships    |         9 |
| Notifications  |         6 |
| Reports        |         3 |
| Total          |        40 |

Two additional diagnostic endpoints are provided.

See [REST API Reference](docs/API.md) for request parameters,
response structures, authentication, authorization rules, and
error handling.

## Analytical Reports

Three read-only reports are available to authenticated users.

### Top Posts

Ranks posts by their number of likes.

```http
GET /api/reports/top-posts
```

### Most Active Users

Ranks users by their combined number of posts and comments.

```http
GET /api/reports/active-users
```

### Users Without Posts

Identifies users who currently have no posts.

```http
GET /api/reports/users-without-posts
```

These reports demonstrate SQL aggregation, joins, distinct counts,
and subqueries.

## Automated Testing

The backend includes ten automated test suites.

Tests must run against the dedicated `social_media_test` database.

Do not execute integration tests against the application database.

### 1. Stop the Application Server

If the backend is running with `DB_NAME=social_media_db`, stop it
using Ctrl+C.

### 2. Configure the Test Database

Update the local `.env` file:

```dotenv
NODE_ENV=development
DB_NAME=social_media_test
AUTH_TEST_BASE_URL=http://localhost:5000
```

Keep the other environment variables unchanged.

### 3. Start the Test Server

From the backend directory:

```bash
npm run dev
```

In a separate terminal, verify the database:

```bash
curl http://localhost:5000/api/db-test
```

Confirm that the response contains:

```json
{
  "dbName": "social_media_test"
}
```

Other diagnostic fields will also be present.

### 4. Run All Tests

In the second terminal, from the backend directory:

```bash
npm test
```

The test suites run sequentially.

| Test suite     | Command                    | Verified checks |
| -------------- | -------------------------- | --------------: |
| SQL queries    | npm run test:sql           |              76 |
| Authentication | npm run test:auth          |              62 |
| Validation     | npm run test:validation    |              20 |
| Users          | npm run test:users         |              53 |
| Posts          | npm run test:posts         |              70 |
| Comments       | npm run test:comments      |              49 |
| Likes          | npm run test:likes         |              40 |
| Friendships    | npm run test:friendships   |              90 |
| Notifications  | npm run test:notifications |              60 |
| Reports        | npm run test:reports       |              40 |
| Total          | npm test                   |             560 |

The SQL suite includes 75 query tests and one final record-count
verification.

The complete backend regression passed all 560 checks with exit
code 0.

Integration tests verify input validation, authentication,
authorization, CRUD operations, notification behavior,
database constraints, and cascade deletion.

Tests use temporary records and verify that original database
record counts are preserved after cleanup.

### 5. Return to the Application Database

After testing:

1. Stop the test server.
2. Change `DB_NAME` back to `social_media_db` in `.env`.
3. Restart the backend.

## Frontend Testing

The frontend includes seven automated test files using Vitest.

Run the following commands from the frontend directory:

```bash
npm run lint
npm test
npm run build
```

The production build is generated in the frontend/dist directory.

| Test file                  | Verified tests |
| -------------------------- | -------------: |
| authRedirect.test.js       |             28 |
| sessionValidation.test.js  |             36 |
| client.test.js             |             34 |
| registerValidation.test.js |             40 |
| api.test.js                |             51 |
| postUtils.test.js          |             46 |
| feedUtils.test.js          |             62 |
| Total                      |            297 |

The final frontend regression passed all 297 automated tests.
ESLint and the production build also completed successfully.

Browser integration checks were performed against the backend
and PostgreSQL test database.

The checks covered authentication, post management, user profiles,
search, comments, likes, friendships, notifications, reports,
account settings, and account deletion.

Temporary test accounts and records were removed after testing.
Final SQL verification confirmed that the original test database
record counts were restored.

The backend and frontend automated test results are reported
separately from browser integration checks.

## Security and Data Integrity

- Passwords are hashed using bcrypt with cost factor 12.
- Authentication uses HS256 JWTs with a two-hour expiration.
- Protected endpoints verify that the authenticated account exists.
- SQL queries use parameterized statements.
- Resource ownership is enforced on the server.
- Database constraints enforce referential integrity.
- Foreign key cascade rules remove dependent records.
- Browser origins are restricted through CORS configuration.
- Database diagnostics are disabled in production mode.
- Production database connections require SSL certificate verification.
- The cloud application role uses restricted database permissions.
- Production login and registration requests use basic rate limiting.
- Custom frontend and backend domains use HTTPS.
- Credentials and secrets are excluded from version control.
- Authentication tokens are stored in browser session storage.
- Protected frontend routes require an authenticated session.
- Frontend validation supplements server-side validation.

## Current Development Status

| Component                   | Status      |
| --------------------------- | ----------- |
| Relational database schema  | Implemented |
| Seed data                   | Implemented |
| SQL query layer             | Implemented |
| Authentication              | Implemented |
| User API                    | Implemented |
| Post API                    | Implemented |
| Comment API                 | Implemented |
| Like API                    | Implemented |
| Friendship API              | Implemented |
| Notification API            | Implemented |
| Report API                  | Implemented |
| Backend automated testing   | Passed      |
| API documentation           | Completed   |
| React frontend              | Implemented |
| Frontend API integration    | Implemented |
| Frontend automated testing  | Passed      |
| Browser integration checks  | Completed   |
| Responsive layout           | Implemented |
| Frontend documentation      | Completed   |
| Cloud PostgreSQL deployment | Completed   |
| Render backend deployment   | Completed   |
| Vercel frontend deployment  | Completed   |
| Custom domains and HTTPS    | Completed   |
| Production smoke testing    | Passed      |

## Current Limitations

- Seeded accounts cannot authenticate until valid credentials are
  established. Demo accounts can be registered through the frontend
  or API.
- Password changes do not immediately revoke previously issued JWTs.
- Some collection endpoints do not support pagination.
- Notifications contain descriptive messages but do not include
  direct references to their source resources.
- The authenticated profile endpoint does not return the email
  address.
- Production authentication rate limiting uses in-memory counters
  with a limit of 100 requests per 15 minutes. Counters reset on
  server restart. Per-client IP handling behind the hosting proxy
  and rate-limit exhaustion have not been independently verified.
- Free backend hosting may introduce cold-start delays after
  periods of inactivity.
- Cloud services are subject to free-tier resource limits.
- Two moderate vulnerabilities were reported in development-only
  dependencies. The production backend dependency audit reported
  zero known vulnerabilities at deployment time.
- Large-scale performance and concurrent request behavior have
  not been comprehensively tested.
- Notification counts are refreshed periodically rather than
  through a real-time connection.
- The home feed supports inline likes and comment creation.
  Comment editing, deletion, and liker lists remain available
  on the post details page.
- Some secondary frontend error and authorization cases have not
  been independently tested.

This project is intended for academic demonstration and local
development. The public deployment provides access to the
demonstration application and is not intended as a commercial
production service. Additional security, monitoring, availability,
and operational controls would be required for production use.
