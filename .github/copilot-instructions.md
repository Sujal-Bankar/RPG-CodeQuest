# Workspace Instructions for CodeQuest

This repository is a small Python web app + static frontend project.

## Project overview

- Backend: `Python` + `Flask` in `app.py`.
- Database: local SQLite file `codequest.db`.
- Frontend: Jinja2 HTML templates in `templates/`, JS in `static/`, and additional assets in `assets/`.
- Deployment metadata: `render.yaml` defines the service build/start commands.
- There is no test suite configured yet.

## What to keep in mind

- `app.py` is the main application and contains route handlers, database helpers, and level/challenge data.
- `LEVELS` is defined in `app.py` and drives the learning game content.
- `render.yaml` indicates the app runs as a Python web service with `pip install -r requirements.txt` and `gunicorn app:app`.
- The repository mixes backend logic and UI templates; changes often require both server and template updates.

## Common tasks

- Fix or extend Flask routes, authentication, and database persistence.
- Add or update game levels, challenges, and progress tracking.
- Modify templates in `templates/` and related frontend behavior in `static/app.js`.
- Keep the SQLite schema in sync with `init_db()` in `app.py`.
- Preserve the existing `DB_PATH` and session handling patterns unless explicitly refactoring.

## Useful file targets

- `app.py` — application entrypoint, Flask routes, database logic, and game content.
- `templates/*.html` — rendered views and UI structure.
- `static/app.js` — client-side behavior.
- `requirements.txt` — runtime Python dependencies.
- `render.yaml` — service configuration for deployment.

## Best practices for edits

- Prefer minimal changes to existing backend route signatures when adding new features.
- Keep static asset paths consistent with the Flask route for `assets/`.
- If you need to update the secret key or session handling, note that `app.secret_key` is currently a placeholder.
- Do not assume a test suite exists; if you add functionality, suggest adding basic tests.

## Helpful prompts

- "Help me add a new challenge level to this Flask-based game app."
- "Update the `templates/index.html` page for a better game progress UI while keeping the backend route behavior unchanged."
- "Inspect `app.py` and suggest improvements for the SQLite schema and user progress saving logic."
