# YouTube Moderation Practicum

This repository contains the YouTube Moderation application, its backend API, frontend web application, and Chromium browser extension.

The project is organized into three main components:

- `API/`: FastAPI backend, database models, and database migrations.
- `Web/`: React frontend application.
- `Extension/`: Chromium browser extension.

Follow the setup instructions below to configure each component.

---

# 1. Backend Setup

## Prerequisites

Install the following software:

- [Python](https://www.python.org/downloads/)
- [uv](https://docs.astral.sh/uv/)
- [PostgreSQL](https://www.postgresql.org/download/)

[pgAdmin](https://www.pgadmin.org/download/) is also recommended for managing the PostgreSQL database through a graphical interface.

## 1.1. Configure the environment

Navigate to the `API/` directory.

Rename `.env.example` to `.env` and fill in the required environment variables:

```env
DATABASE_URL=postgresql+psycopg://username:password@localhost:5432/Youtube
YOUTUBE_API_KEY=your_youtube_api_key
SECRET_KEY=your_secret_key
ENCRYPTION_KEY=your_fernet_key
```

**Environment variables:**

| Variable | Description |
|---|---|
| `DATABASE_URL` | Connection string for the PostgreSQL database. |
| `YOUTUBE_API_KEY` | Optional. Fallback YouTube Data API v3 key, used only by workspaces that haven't saved their own key in Settings. |
| `SECRET_KEY` | Secret used for application security, including JWT authentication. |
| `ENCRYPTION_KEY` | Fernet key used to encrypt per-workspace YouTube API keys in the database. Generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Changing it makes saved keys unreadable. |

You must generate your own `SECRET_KEY`. You can generate one using Python:

```python
import secrets
print(secrets.token_hex(64))
```

Copy the generated value into the `SECRET_KEY` field.

**Important:** Do not commit your `.env` file or share its contents. Each developer should maintain their own local environment configuration.

## 1.2. Set up PostgreSQL

1. Install PostgreSQL.
2. During installation, configure a password for the default `postgres` user.
3. You can skip StackBuilder during installation.
4. Open pgAdmin, if installed.
5. Expand **Servers** and connect to your PostgreSQL server.
6. Right-click **Databases** and select **Create > Database**.
7. Give the database a name, such as `Youtube`.
8. Save the database.

Update the `DATABASE_URL` in your `.env` file to match your PostgreSQL username, password, and database name.

For example:

```env
DATABASE_URL=postgresql+psycopg://postgres:your_password@localhost:5432/Youtube
```

The database must exist before running the backend migrations.

## 1.3. Install Python dependencies

From the `API/` directory, install the project's Python dependencies:

```bash
uv pip install -r requirements.txt
```

If the project is being managed through `pyproject.toml` and `uv.lock`, use the following instead:

```bash
uv sync
```

When adding new Python dependencies, make sure the dependency information is updated and committed so other developers can install the same packages.

If using `requirements.txt`, update it after installing dependencies:

```bash
uv pip freeze > requirements.txt
```

## 1.4. Initialize the database

The project uses **Alembic** to manage database schema changes.

After configuring PostgreSQL and installing the dependencies, run:

```bash
uv run alembic upgrade head
```

This applies all migrations that have been committed to the repository, bringing your database up to the latest schema version.

See the [Alembic Setup](#2-alembic-setup) section for more information about creating and applying migrations.

## 1.5. Run the backend

Open a terminal in the `API/` directory and run:

```bash
uv run fastapi dev
```

The backend should now be available at:

- API: `http://127.0.0.1:8000`
- Interactive API documentation: `http://127.0.0.1:8000/docs`

Keep the backend running while using the frontend application.

---

# 2. Alembic Setup

Alembic manages database schema changes and keeps developers' databases synchronized with the project's SQLAlchemy models.

Whenever a developer changes a database model, they must create a migration and commit it to the repository. Other developers can then apply that migration to their own databases.

## 2.1. Applying existing migrations

After pulling changes from the repository, run this command from the `API/` directory:

```bash
uv run alembic upgrade head
```

This applies any migrations that have been added since your database was last updated.

You should run this command regularly, especially after pulling changes from GitHub.

## 2.2. Creating a migration

When modifying database models, create a new migration using:

```bash
uv run alembic revision --autogenerate -m "describe your changes"
```

For example:

```bash
uv run alembic revision --autogenerate -m "add workspace permissions"
```

Alembic compares the current SQLAlchemy models against the database schema and generates a migration containing the detected changes.

**Important:** Autogenerated migrations must be reviewed before applying them. Alembic may not detect every type of schema change, and some generated operations may require manual adjustments.

Once the migration has been reviewed, apply it to your local database:

```bash
uv run alembic upgrade head
```

Commit the migration file along with the model changes so other developers can apply it.

## 2.3. Checking for missing migrations

To check whether your database schema differs from your SQLAlchemy models, run:

```bash
uv run alembic check
```

If everything is synchronized, Alembic should report:

```text
No new upgrade operations detected.
```

This is useful for checking whether model changes have been accounted for in migrations.

---

# 3. Frontend Setup

## Prerequisites

Install [Node.js](https://nodejs.org/), preferably the current LTS version. npm is included with Node.js.

## 3.1. Install dependencies

Open a terminal in the `Web/` directory:

```bash
cd Web
```

Install the frontend dependencies:

```bash
npm install
```

If the repository includes a `package-lock.json`, you can also use `npm ci` to install the exact dependency versions recorded in the lockfile.

## 3.2. Run the frontend

Start the Vite development server:

```bash
npm run dev
```

Open the local URL printed in the terminal to access the web application.

The backend API must also be running for the application to retrieve data and perform API operations.

## 3.3. Deploy the web frontend to Render

The frontend uses React Router, so Render must serve `index.html` for client-side routes such as `/login`, `/register`, and `/comments`. The root `render.yaml` defines the Vite static site and includes this rewrite:

```yaml
source: /*
destination: /index.html
```

For a Render Static Site configured directly in the dashboard, add a rule under **Settings > Redirects/Rewrites** with action **Rewrite**, source `/*`, and destination `/index.html`. This keeps the requested URL in the browser while allowing React Router to display the matching page. If you connect the root `render.yaml` as a Blueprint for an existing site, set its `name` to that site's Render service name so Render updates the existing service.

The static site also needs `VITE_API_URL` set to the public base URL of the FastAPI service, for example `https://your-api-service.onrender.com`. Set this in **Render > Static Site > Environment** and rebuild the site after changing it. `VITE_API_URL` is embedded into the generated JavaScript at build time; the Vite configuration fails a Render build when it is missing instead of silently using `localhost:8000`.

For the API service, set `FRONTEND_URL` to the exact public origin of the static site (including `https://`, without a path) so browser requests pass CORS checks. Apply database migrations from the `API/` directory before serving the updated API:

```bash
uv run alembic upgrade head
```

The invitation routes require the `workspace_invitations` table and the invitation permissions column from the migrations at the current Alembic head. The root Blueprint configures the frontend static site only; configure these API environment variables and migrations on whichever service hosts FastAPI.

---

# 4. Browser Extension Setup

## Prerequisites

Install the following:

- [Node.js](https://nodejs.org/) and npm.
- A Chromium-based browser, such as Google Chrome, Microsoft Edge, Brave, or Vivaldi.

## 4.1. Install dependencies

From the root of the repository, navigate to the `Extension/` directory:

```bash
cd Extension
```

Install the required npm packages:

```bash
npm install
```

## 4.2. Build the extension

Set the hosted API URL in `Extension/.env.production`:

```env
VITE_API_URL=https://your-api-service.onrender.com
```

Use the Render URL for the middleware/API service, not the frontend site. The build embeds this URL in the extension and adds its host to the extension's permissions. For local development, omit this file to use `http://localhost:8000`.

Build the extension:

```bash
npm run build
```

The compiled extension will be generated in the `dist/` directory.

Run this command again whenever you make changes to the extension's source code.

## 4.3. Load the extension into your browser

1. Open your Chromium-based browser.
2. Navigate to `chrome://extensions` (or the equivalent extensions page for your browser).
3. Enable **Developer mode** using the toggle in the upper-right corner.
4. Click **Load unpacked**.
5. Select the `Extension/dist/` directory.

The extension should now appear in your installed extensions list.

## 4.4. Open the side panel

Click the YouTube Moderation extension icon in your browser's toolbar to open the side panel.

If you rebuild the extension after making changes:

1. Return to the browser's extensions page.
2. Find the YouTube Moderation extension.
3. Click **Reload** to load the updated build.

## 4.5. Development commands

Run these commands from the `Extension/` directory.

| Command | Description |
|---|---|
| `npm install` | Install extension dependencies. |
| `npm run dev` | Start the Vite development server. |
| `npm run build` | Build the extension into the `dist/` directory. |

The Vite development server is intended for frontend development. It does not replace loading the built extension into your browser for extension-specific testing.

## 4.6. Project structure

Some important extension files and directories:

| Path | Description |
|---|---|
| `public/manifest.json` | Defines extension metadata, permissions, background service worker, and side panel configuration. |
| `src/background/service-worker.js` | Handles background extension functionality. |
| `src/sidepanel/` | Contains the React side panel interface and styles. |
| `vite.config.js` | Configures Vite to build the extension and background service worker. |
| `dist/` | Contains the compiled extension files loaded by the browser. |

**Do not edit files inside `dist/` directly.** They are generated during the build process and will be overwritten the next time the extension is built.

## 4.7. Troubleshooting

**The browser reports that the background service worker could not be loaded.**

Run the following commands from the `Extension/` directory:

```powershell
npm run build
Test-Path .\dist\background.js
Get-Content .\dist\manifest.json
```

Verify that `dist/background.js` exists and that `dist/manifest.json` references the correct service worker path.

**Changes do not appear in the browser.**

1. Run `npm run build` from the `Extension/` directory.
2. Navigate to the browser's extensions page.
3. Click **Reload** on the YouTube Moderation extension.

**The browser does not recognize the extension.**

Make sure you selected the `Extension/dist/` directory when using **Load unpacked**, rather than the `Extension/` source directory.

---

# 5. General Development Notes

- Keep your local `.env` file private. Do not commit API keys, passwords, or secret keys.
- Pull the latest repository changes regularly.
- Apply new database migrations after pulling changes.
- Create and commit an Alembic migration whenever you modify database models.
- Review autogenerated migrations before applying or committing them.
- Keep dependency files updated when adding or changing project dependencies.
- Do not manually edit generated build files inside `Extension/dist/`.
