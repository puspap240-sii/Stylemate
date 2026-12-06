# Project Standards

- Keep the runnable app in the root-level `frontend/` and `backend/` folders.
- Use React components and plain CSS for the interface; keep API access in `frontend/src/api.js`.
- Keep database changes in `backend/database.sql`; use parameterized MySQL queries.
- Require ownership checks for user data and keep session cookies HTTP-only.
- Validate all user input on the server, including uploaded image type and size.
- Keep custom and production secrets in `backend/.env`; commit only `backend/.env.example`. Local development uses documented defaults.
- Document meaningful limits and local setup requirements in the root README.
