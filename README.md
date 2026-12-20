# Vipera Grid

Vipera Grid is a browser-based 3D snake game built with React, TypeScript, Three.js, and Firebase. It includes manual play, Hamiltonian and BFS-based solver modes, a pathfinding/telemetry inspector, multiple board sizes and themes, and optional account-backed progress.

## Requirements

- Bun 1.4.2
- A Firebase web API key for the configured Firebase project

The Firebase web API key is included in the browser bundle at build time. It is public by design: restrict it to the app's required Firebase APIs and approved HTTP referrers. Do not commit `.env.local` or other environment files.

## Run locally

```sh
bun install --frozen-lockfile
cp .env.example .env.local
```

Set `VITE_FIREBASE_API_KEY` in `.env.local` to the restricted Firebase web API key, then start the app:

```sh
bun run dev
```

Vite serves the app at `http://localhost:3000`.

## Checks and build

```sh
bun run test
bun run lint
bun audit --audit-level=high
bun run build
```

`lint` runs the TypeScript check and Firebase Firestore-rules lint. GitHub Actions runs the same checks for pushes and pull requests targeting `main`.

## Deploy to Firebase Hosting

After authenticating with the Firebase CLI and configuring the local API key:

```sh
bun run build
firebase deploy --only hosting --project gen-lang-client-0786696912
```

Hosting serves the `dist/` directory and rewrites app routes to `index.html`. Firestore rules are configured in `firebase.json` but are not deployed by the Hosting-only command.
