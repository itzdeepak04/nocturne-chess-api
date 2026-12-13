# Nocturne Chess API

Production NestJS + MongoDB + Socket.IO backend powering **Nocturne Chess**: authentication, user profiles, friend requests, realtime multiplayer chess matches, clocks, draw offers, match history, and WebRTC voice/chat signalling.

## Features

- **Authentication & Users**
  - Email/password registration (`bcryptjs` hashing) and JWT authentication (`@nestjs/jwt`, `passport-jwt`).
  - Auto-generated unique public player IDs (`NC-XXXXXX`) for friend discovery.
- **Friends & Presence**
  - Send, accept, decline, and list friend requests (mutual pending requests auto-accept), plus unfriend support.
  - Live online presence tracking across user sockets (`presence:check`, `presence:changed`).
- **Multiplayer Chess Matches**
  - Server-authoritative move validation with `chess.js`, optimistic concurrency on `moves` length, and automatic checkmate/stalemate/repetition/insufficient-material/50-move resolution.
  - Private 6-character room codes, timed matches (`timeControl` with increment and server-verified timeout claims), draw offers (`offer` / `accept` / `decline`), resignation, and match history + W/D/L stats (`GET /matches`).
  - Realtime Socket.IO `/game` broadcasts (`match:updated`, `invite:received`, `invite:responded`) for moves, joins, resignations, draws, and timeouts.
- **Match Communication**
  - Persistent per-match text chat (`TTL`-indexed) and ephemeral WebRTC signalling relay (`ready`, SDP offers/answers, ICE candidates) with optional STUN/TURN configuration.

## Architecture

- **Strict layered boundaries**: Database queries are isolated to DAO implementations.
  - Request flow: `Controller / Gateway → Abstract Service → Service → Abstract DAO → DAO → Mongoose Schema`
- **`CoreModule`** (`@Global()`): Configures environment variables, JWT module, `JwtAuthGuard`, and global `ApiExceptionFilter`.
- **`bootstrap.ts`**: Applies `/api` global prefix, `helmet`, CORS, and `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`).

## Folder Structure

```text
chess-api/
├── nest-cli.json
├── package.json
├── tsconfig.json
├── .env.example
├── .env.voice.example
├── VOICE-CHAT.md
├── tests/
│   ├── communication.test.cjs      # Chat, TURN config & WebRTC signal tests
│   ├── match-play.test.cjs         # Match rules, clocks, draws, friends & gateway tests
│   └── schema-startup.test.cjs     # Module wiring & Mongoose schema checks
└── src/
    ├── main.ts                     # Server entrypoint
    ├── bootstrap.ts                # Express/Nest middleware, prefix, CORS & validation
    ├── app.module.ts               # Root module & MongoDB connection
    ├── app.controller.ts           # Health check endpoint
    ├── common/
    │   ├── decorators/             # @CurrentUser()
    │   ├── filters/                # Global ApiExceptionFilter
    │   ├── messages/               # Centralized response/error constants
    │   └── utils/                  # Standardized response envelope helper
    ├── core/
    │   ├── core.module.ts          # Global Config, JWT & exception filter setup
    │   └── auth/jwt-auth.guard.ts  # HTTP JWT guard
    └── modules/
        ├── auth/                   # Registration, login & JWT strategy
        ├── users/                  # Public user lookup & friend list storage
        ├── friends/                # Friend requests (send, accept, decline, remove)
        ├── matches/                # Match lifecycle, clocks, draws, moves & history
        ├── realtime/               # Socket.IO /game gateway & SocketAuthGuard
        └── communication/          # Match chat & WebRTC signalling/ICE config
```

Each feature module under `src/modules/<feature>/` follows:
- `controllers/` — HTTP route handlers & DTO binding
- `dto/` — `class-validator` request payloads
- `schemas/` — Mongoose schemas & indexes
- `services/` — Abstract contract + business logic implementation
- `dao/` — Abstract contract + Mongoose persistence implementation

## Prerequisites

- **Node.js** `22.x` and `npm`
- **MongoDB** running locally or a MongoDB Atlas connection string

## Running Locally

1. Install dependencies:
   ```sh
   npm ci
   ```
2. Copy `.env.example` to `.env` and configure your environment values:
   ```sh
   cp .env.example .env
   ```
3. Start the API in watch mode:
   ```sh
   npm run start:dev
   ```
4. Verify health check at [http://localhost:3000/api](http://localhost:3000/api) (or configured `PORT`).

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP & Socket.IO listening port |
| `MONGODB_URI` | *(required)* | MongoDB connection string |
| `JWT_SECRET` | *(required)* | Secret key used to sign/verify JWTs |
| `JWT_EXPIRES_IN` | `15m` | JWT token expiration (e.g. `7d`, `12h`) |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `TURN_URLS` | *(optional)* | Comma-separated `turn:` / `turns:` relay URLs |
| `TURN_USERNAME` | *(optional)* | Managed TURN username |
| `TURN_PASSWORD` | *(optional)* | Managed TURN credential |
| `TURN_SECRET` | *(optional)* | Coturn shared static-auth-secret |

## API Overview

### REST Endpoints (`/api` prefix)
- **Auth**: `POST /auth/register`, `POST /auth/login`
- **Users**: `GET /users/lookup/:publicId`, `GET /users/:id`
- **Friends**: `GET /friends`, `GET /friends/requests`, `POST /friends/requests`, `PATCH /friends/requests/:id/accept`, `PATCH /friends/requests/:id/decline`, `DELETE /friends/:id`
- **Matches**: `GET /matches`, `POST /matches`, `POST /matches/join`, `GET /matches/:id`, `POST /matches/:id/moves`, `POST /matches/:id/draw`, `POST /matches/:id/timeout`, `POST /matches/:id/quit`
- **Communication**: `GET /matches/:id/communication/config`, `GET|POST /matches/:id/communication/messages`, `GET|POST /matches/:id/communication/signals`

### Socket.IO Events (`/game` namespace, `auth.token` JWT)
- Client → Server: `presence:check`, `match:subscribe`, `match:unsubscribe`, `match:move`, `invite:send`, `invite:respond`
- Server → Client: `presence:changed`, `match:updated`, `invite:received`, `invite:responded`

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run build` | Compile TypeScript to `dist/` via Nest CLI |
| `npm run start:dev` | Run NestJS in watch mode |
| `npm run start:prod` | Run compiled production server (`node dist/main.js`) |
| `npm test` | Run Jest suite (`jest --runInBand`) |

## Testing

Build `dist/` and run the Node integration/unit suite:

```sh
npm run build
node --test tests/*.test.cjs
```
