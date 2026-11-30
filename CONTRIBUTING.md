# Contributing

Moja kawa is a small, self-hosted coffee recipe PWA. Changes should keep the interface compact, work on phones and tablets, and preserve offline editing and existing data.

## Get started

1. Fork and clone the repository.
2. Run `python3 server.py`, or use the Docker Compose command in the [README](README.md#quick-start).
3. Open `http://localhost:8080`. Use a separate `DB_PATH` for experiments involving deletes, imports or migrations.

The server has no third-party Python dependencies. The frontend has no build step. Node.js 20+ is needed only to run JavaScript tests.

## Before opening a pull request

- Keep changes focused and describe the user-visible problem and result.
- Run the checks relevant to your change:

  ```sh
  python3 -m unittest discover -s tests -v
  node --test tests/*.test.mjs
  ```

- For interface changes, check a narrow phone view and a tablet view. Include a screenshot when the appearance changes.
- If cached frontend assets change, increment `CACHE` in `static/sw.js` and verify the update path.
- For storage and sync changes, verify existing databases, pending offline edits, conflicts, and deleting/re-importing a coffee. Do not silently drop data or overwrite concurrent changes.
- If API behaviour changes, update `static/openapi.json` and `static/agent-api.md`. Keep file-import rules and `examples/` consistent when changing the recipe format.
- Keep secrets, `.env`, personal databases and private exports out of commits, issues and screenshots.

Use the issue templates for reproducible bugs or focused feature requests. For changes that expand the product substantially, open an issue first. Keep the app's current Polish interface consistent; repository documentation and the agent API guide use English.
