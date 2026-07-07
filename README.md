# IP Monitoring

HTTP request monitoring server that logs every incoming request to SQLite in real time and exposes a paginated REST API to query the collected data.

## Features

- Logs IP address, timestamp, HTTP method, path, status code, response time, user agent, referer, and content length
- Writes logs to SQLite immediately when each request completes
- Paginated API for browsing request history
- Health check endpoint
- Production build that ships a small `dist/` package (~2.5 MB vs full `node_modules`)

## Requirements

- Node.js 20+

## Quick Start

```bash
npm install
cp .env.example .env   # optional — defaults work out of the box
npm start
```

The server starts at `http://localhost:3000` by default.

## Configuration

Environment variables are loaded from `.env` in the project root (or `dist/.env` in production).

| Variable  | Default                 | Description                          |
|-----------|-------------------------|--------------------------------------|
| `PORT`    | `3000`                  | HTTP port the server listens on      |
| `DB_PATH` | `./data/requests.db`    | Path to the SQLite database file     |

## Scripts

| Command            | Description                                      |
|--------------------|--------------------------------------------------|
| `npm start`        | Run the server (development source)              |
| `npm run dev`      | Run with file-watch auto-restart                 |
| `npm run build`    | Build a production package into `dist/`          |
| `npm run start:prod` | Run the bundled production build               |
| `npm run clean`    | Remove the `dist/` folder                        |

## Production Build

```bash
npm run build
```

This creates a self-contained `dist/` folder containing:

- `index.cjs` — bundled application (Express, dotenv, app code)
- `node_modules/` — native SQLite runtime only (`better-sqlite3`)
- `data/` — database directory
- `.env` — copied from project root (edit before deploying)

Ship the entire `dist/` folder to your server:

```bash
cd dist
node index.cjs
```

> **Note:** `better-sqlite3` includes a platform-specific native binary. Run `npm run build` on the same OS/architecture as your deployment target.

---

## API Reference

Base URL: `http://localhost:3000`

All JSON responses use `Content-Type: application/json`.

### Health Check

```
GET /health
```

Returns server status.

**Response `200 OK`**

```json
{
  "status": "ok"
}
```

---

### List Request Logs

```
GET /api/logs
```

Returns a paginated list of request logs, ordered by most recent first.

#### Query Parameters

| Parameter  | Type    | Default | Max   | Description                                      |
|------------|---------|---------|-------|--------------------------------------------------|
| `page`     | integer | `1`     | —     | Page number (1-based)                            |
| `perPage`  | integer | `20`    | `100` | Number of records per page                       |
| `limit`    | integer | `20`    | `100` | Alias for `perPage`                              |

Invalid or missing values fall back to defaults. `perPage` / `limit` are capped at 100.

#### Example Requests

```bash
# First page, default page size (20)
curl "http://localhost:3000/api/logs"

# Page 2 with 10 records per page
curl "http://localhost:3000/api/logs?page=2&perPage=10"

# Using limit alias
curl "http://localhost:3000/api/logs?page=1&limit=50"
```

#### Response `200 OK`

```json
{
  "data": [
    {
      "id": 1,
      "ipAddress": "192.168.1.10",
      "method": "GET",
      "path": "/api/logs?page=1",
      "statusCode": 200,
      "responseTimeMs": 4.32,
      "userAgent": "curl/8.13.0",
      "referer": null,
      "contentLength": 512,
      "createdAt": "2026-07-07T18:58:58.879Z"
    }
  ],
  "pagination": {
    "page": 1,
    "perPage": 20,
    "total": 1,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

#### Response Fields

**`data[]` — request log object**

| Field             | Type           | Description                                      |
|-------------------|----------------|--------------------------------------------------|
| `id`              | integer        | Auto-incrementing log ID                         |
| `ipAddress`       | string         | Client IP (`X-Forwarded-For` respected behind proxy) |
| `method`          | string         | HTTP method (GET, POST, etc.)                    |
| `path`            | string         | Request URL including query string               |
| `statusCode`      | integer        | HTTP response status code                        |
| `responseTimeMs`  | number         | Time to serve the request in milliseconds        |
| `userAgent`       | string \| null | `User-Agent` header                              |
| `referer`         | string \| null | `Referer` header                                 |
| `contentLength`   | integer \| null| Response `Content-Length` if present             |
| `createdAt`       | string         | ISO 8601 timestamp (UTC)                         |

**`pagination` — pagination metadata**

| Field        | Type    | Description                              |
|--------------|---------|------------------------------------------|
| `page`       | integer | Current page number                      |
| `perPage`    | integer | Records returned per page                |
| `total`      | integer | Total number of records in the database  |
| `totalPages` | integer | Total number of pages                    |
| `hasNext`    | boolean | `true` if a next page exists             |
| `hasPrev`    | boolean | `true` if a previous page exists         |

---

### Error Responses

**`404 Not Found`** — unrecognised route

```json
{
  "error": "Not found"
}
```

**`500 Internal Server Error`** — unhandled server error

```json
{
  "error": "Internal server error"
}
```

---

## Project Structure

```
ip-monitoring/
├── src/
│   ├── index.js              # Server entry point
│   ├── app.js                # Express app setup
│   ├── config.js             # Environment configuration
│   ├── db/
│   │   └── database.js       # SQLite schema and queries
│   ├── middleware/
│   │   └── requestLogger.js  # Real-time request logging
│   └── routes/
│       └── logs.js           # Paginated logs API
├── scripts/
│   └── build.mjs             # Production build script
├── data/                     # SQLite database (gitignored)
├── dist/                     # Production build output (gitignored)
├── .env.example
└── package.json
```

## License

MIT
