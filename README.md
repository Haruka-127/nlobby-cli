# N Lobby CLI

> **Note:** The developer assumes no responsibility for any damages that may occur from using this tool. This software was developed for educational purposes and its operation is not guaranteed.

A dual-mode CLI and Model Context Protocol (MCP) server for accessing N Lobby school portal data. Use it interactively from the terminal with `nlobby`, or connect it to an AI assistant as an MCP server with `nlobby serve`.

## Features

- **CLI Mode**: Access N Lobby data directly from the terminal — news, schedule, courses, profile, and more
- **MCP Mode**: Full MCP server compatible with Claude, Cursor, and other MCP-enabled AI assistants
- **Browser-based Authentication**: Interactive login via automated Puppeteer browser window
- **Session Persistence**: CLI mode saves cookies to `~/.nlobby/session` for seamless subsequent use
- **School Information Access**: Retrieve announcements, schedules, and learning resources
- **Required Courses Management**: Access required course information and academic data
- **Multiple Calendar Types**: Support for both personal and school calendars
- **User Role Support**: Different access levels for students, parents, and staff

## Installation

### Option 1: Install from npm (Recommended)

```bash
npm install -g nlobby-cli
```

### Option 2: Development Installation

1. Clone the repository:

```bash
git clone https://github.com/minagishl/nlobby-cli.git
cd nlobby-cli
```

2. Install dependencies:

```bash
pnpm install
```

3. Build the project:

```bash
pnpm run build
```

## Configuration

Create a `.env` file if you need to override defaults (optional):

```env
NLOBBY_BASE_URL=https://nlobby.nnn.ed.jp
MCP_SERVER_NAME=nlobby-cli
MCP_SERVER_VERSION=1.6.0
```

---

## HTTP server with Docker Compose

Use a single N Lobby account per server. Each client with the HTTP bearer token can access the same school data and invoke tools that make changes. Keep this service private.

1. Put your own [Netscape-format cookie export](https://curl.se/docs/http-cookies.html#cookie-file-format) outside the repository. The file must be readable by the container user (UID 1000). Keep access restricted.
2. Copy `.env.example` to `.env`. Set `NLOBBY_COOKIE_FILE` to the host path and `NLOBBY_MCP_TOKEN` to a separate random value generated with `openssl rand -hex 32`. Keep both files private.
3. Run the following commands from the repository.

```bash
docker compose up -d --build
docker compose exec nlobby node /app/dist/index.js health --json
```

Connect your MCP client using [Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) and configure the following values in its connection settings.

| Setting     | Value                                               |
| ----------- | --------------------------------------------------- |
| URL         | `http://127.0.0.1:3000/mcp`                         |
| HTTP header | `Authorization: Bearer <value of NLOBBY_MCP_TOKEN>` |

### Compose settings in .env

| Variable                | Default         | Purpose                                                                                        |
| ----------------------- | --------------- | ---------------------------------------------------------------------------------------------- |
| `NLOBBY_BIND`           | `127.0.0.1`     | Host address published by Docker                                                               |
| `NLOBBY_PORT`           | `3000`          | Published host port. The container listens on port 3000.                                       |
| `NLOBBY_COOKIE_FILE`    | `./cookies.txt` | Read-only input file on the Docker host                                                        |
| `NLOBBY_MCP_TOKEN`      | Required        | Private HTTP client bearer token                                                               |
| `NLOBBY_ALLOWED_ORIGIN` | Empty           | Exact browser origin including scheme and optional port. By default, clients must omit Origin. |

For example, set `NLOBBY_PORT=8080` for `http://127.0.0.1:8080/mcp`. Keep loopback binding when using a local HTTPS reverse proxy. If you publish to another interface, restrict network access and use TLS before sending the bearer token. Apply changes with `docker compose up -d --force-recreate`.

Compose mounts the export as a read-only secret. The app reads it on startup and verifies it on first use. Session updates go to the `sessions` volume, keyed by the file contents. Restarting the container with the same export reuses the renewed session. After the server revokes or expires a session, replace the export and recreate the container. A different export uses a separate cache. `docker compose down` preserves this volume.

Outside Docker, `nlobby serve --http` uses the same environment variables. Without `NLOBBY_COOKIE_FILE` it uses the CLI login. `nlobby serve` and `nlobby mcp` still use stdio.

---

## CLI Usage

### Authentication

```bash
# Interactive browser login (recommended)
nlobby login

# Set cookies manually
nlobby cookies set "__Secure-next-auth.session-token=ey...;"

# Import and verify your own N Lobby cookie export once
nlobby cookies import /path/to/cookies.txt

# Inspect local state, then ask the server to renew the current session
nlobby cookies check
nlobby cookies refresh
```

### News

```bash
# List latest news (default: 10, newest first)
nlobby news

# Filter and sort
nlobby news --limit 20 --category お知らせ --sort oldest --unread

# Show full article
nlobby news show 980

# Download the first attachment to /tmp
nlobby news download 980 --index 1 --output-dir /tmp

# List unread articles and fill missing article bodies for one page
nlobby news unread-info --page 1 --limit 10 --include-body --json

# Mark as read and verify the article in the list
nlobby news read 980
```

### Schedule & Calendar

```bash
# Today's calendar
nlobby calendar --period today

# Specific date
nlobby schedule 2026-04-01

# This week's personal calendar
nlobby calendar

# School calendar for a date range
nlobby calendar --type school --from 2026-04-01 --to 2026-04-07
```

### Courses

```bash
# All required courses
nlobby courses

# Filter by grade / semester
nlobby courses --grade 2 --semester 2025
```

### Profile & Health

```bash
nlobby profile
nlobby health
```

### MCP Server

```bash
# Start MCP server (stdio transport)
nlobby serve
# or
nlobby mcp
```

> All commands support `--json` to output raw JSON instead of formatted text.

---

## MCP Usage

<details>
<summary>Setup with Cursor and Other MCP Clients</summary>

### Cursor IDE Setup

[![Install MCP Server](https://cursor.com/deeplink/mcp-install-dark.svg)](cursor://anysphere.cursor-deeplink/mcp/install?name=nlobby&config=eyJlbnYiOnsiTkxPQkJZX0JBU0VfVVJMIjoiaHR0cHM6Ly9ubG9iYnkubm5uLmVkLmpwIn0sImNvbW1hbmQiOiJucHggLXkgbmxvYmJ5LWNsaSBzZXJ2ZSJ9)

Add the following to your Cursor settings (`~/.cursor/config.json`):

```json
{
  "mcpServers": {
    "nlobby": {
      "command": "npx",
      "args": ["-y", "nlobby-cli", "serve"],
      "env": {
        "NLOBBY_BASE_URL": "https://nlobby.nnn.ed.jp"
      }
    }
  }
}
```

### Claude Desktop Setup

Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "nlobby": {
      "command": "npx",
      "args": ["-y", "nlobby-cli", "serve"],
      "env": {
        "NLOBBY_BASE_URL": "https://nlobby.nnn.ed.jp"
      }
    }
  }
}
```

### Other MCP Clients

For any MCP-compatible client, use:

- **Command**: `nlobby serve` (if installed globally) or `node /path/to/dist/index.js serve`
- **Protocol**: stdio
- **Environment**: Optional environment variables as listed in the Configuration section

</details>

### MCP Resources

| URI                           | Description                               |
| ----------------------------- | ----------------------------------------- |
| `nlobby://news`               | School news and notices                   |
| `nlobby://schedule`           | Daily class schedule and events           |
| `nlobby://required-courses`   | Required courses and academic information |
| `nlobby://learning-resources` | Learning materials and assignments        |
| `nlobby://user-profile`       | Current user information                  |

### MCP Tools

#### Authentication

| Tool                    | Description                                                 |
| ----------------------- | ----------------------------------------------------------- |
| `interactive_login`     | Open browser for manual login (recommended)                 |
| `login_help`            | Personalized login help and troubleshooting                 |
| `set_cookies`           | Manually set authentication cookies                         |
| `check_cookies`         | Check authentication cookie status                          |
| `refresh_session`       | Verify the current session and apply server-issued renewals |
| `verify_authentication` | Verify authentication status across all clients             |

#### News

| Tool                       | Key Parameters                                        | Description                               |
| -------------------------- | ----------------------------------------------------- | ----------------------------------------- |
| `get_news`                 | `category?` `limit?` `sort?` `tab?` `page?` `unread?` | Retrieve school news with filtering       |
| `get_news_detail`          | `newsId` `markAsRead?`                                | Full detail for a specific article        |
| `mark_news_as_read`        | `ids` (array)                                         | Mark articles as read                     |
| `get_unread_news_info`     | `page?` `limit?` `include_body?`                      | Page through unread articles              |
| `download_news_attachment` | `newsId` `index?` `outputDir?`                        | Download an attachment (zero-based index) |

Unread pages start at 1. The limit defaults to 10 and is capped at 100. Compare `totalCount` (reported) with `availableCount` (identified), and follow `nextPage` until it is null. Inspect `partial`, `warnings`, and `bodyErrors` before treating a page as complete. With `include_body: true`, only missing bodies on the selected page are fetched. Timeouts are retried once. Fetching bodies does not request read updates.

An explicit read update is successful only when the article's read flag is verified. If the old write endpoint returns HTTP 404, the server tries opening that article in the official web view and rechecks the list. A failed update returns `isError: true`. With `get_news_detail(markAsRead: true)`, the response retains the article and includes `markAsRead.verified`.

#### Schedule & Calendar

| Tool                      | Key Parameters                                     | Description                       |
| ------------------------- | -------------------------------------------------- | --------------------------------- |
| `get_schedule`            | `date?`                                            | Schedule for a date (YYYY-MM-DD)  |
| `get_calendar_events`     | `calendar_type?` `from_date?` `to_date?` `period?` | Calendar events (personal/school) |
| `test_calendar_endpoints` | `from_date?` `to_date?`                            | Test both calendar endpoints      |
| `get_calendar_filters`    |                                                    | Lobby calendar filter definitions |

#### Courses & Exams

| Tool                     | Key Parameters                   | Description                                              |
| ------------------------ | -------------------------------- | -------------------------------------------------------- |
| `get_required_courses`   | `grade?` `semester?` `category?` | Required courses with progress tracking                  |
| `get_learning_resources` | `subject?`                       | Learning materials and unfinished reports                |
| `check_exam_day`         | `date?`                          | Exam mode and personal calendar signals for a Japan date |
| `finish_exam_day_mode`   |                                  | End exam day mode                                        |
| `get_exam_otp`           |                                  | Get one-time password for exam                           |

A negative exam mode or an empty personal calendar leaves `isExamDay` null and `assessment` set to `unknown`. School-wide events are excluded. Check your personal exam notice or admission ticket for a venue assignment.

#### Student portal

| Tool                    | Key parameters                                      | Description                   |
| ----------------------- | --------------------------------------------------- | ----------------------------- |
| `get_schooling`         | `html_only?`                                        | Schooling schedule            |
| `get_schooling_detail`  | `entry_id` `html_only?`                             | Schooling application details |
| `get_designated_school` | `page?` `prefectures?` `school_types?` `html_only?` | Designated school search      |

#### Account & Navigation

| Tool                          | Description                                  |
| ----------------------------- | -------------------------------------------- |
| `get_account_info`            | Extract account info from Next.js page       |
| `get_student_card_screenshot` | Capture student ID card screenshot           |
| `update_last_access`          | Update last access timestamp                 |
| `get_navigation_menus`        | Main navigation menu list                    |
| `get_notifications`           | Notification messages                        |
| `get_user_interests`          | User interest tags (with optional icon data) |
| `get_interest_weights`        | Interest weight scale definitions            |

#### Debugging

| Tool                 | Key Parameters        | Description                    |
| -------------------- | --------------------- | ------------------------------ |
| `health_check`       |                       | Test N Lobby API connection    |
| `debug_connection`   | `endpoint?`           | Detailed connection debugging  |
| `test_page_content`  | `endpoint?` `length?` | Page content retrieval testing |
| `test_trpc_endpoint` | `method` `params?`    | Test a specific tRPC endpoint  |

---

## Authentication and availability

`nlobby login` and `nlobby cookies import <file>` verify the login before saving it. With no configured export, `interactive_login` and `set_cookies` in MCP retain the login in memory by default. Pass `persist: true` to reuse it after restart. A configured cookie file takes precedence over local login commands.

The application checks the [NextAuth session](https://next-auth.js.org/getting-started/client) before protected requests, sharing concurrent checks and caching successful verification for up to five minutes or until one minute before expiry. It applies the server's renewed cookies. A 401 on a GET triggers one refresh and retry. Writes are never retried on a 401. `refresh_session` and `nlobby cookies refresh` force a check. Expired or revoked logins require a fresh sign-in.

`health_check` reports `reachable` and `authenticated` separately. A successful session check does not establish access to individual features. Check schooling and designated schools with their own tools. An unexpected redirect or unrecognized page is an error. A confirmed empty result returns an empty list.

---

## User Types

The server supports three user types based on email domain:

| Type         | Email Domain               |
| ------------ | -------------------------- |
| **Students** | `@nnn.ed.jp`               |
| **Staff**    | `@nnn.ac.jp`               |
| **Parents**  | Any other registered email |

---

## Project Structure

```
src/
├── index.ts              # Entry point — CLI vs MCP mode detection
├── config.ts             # Configuration management
├── logger.ts             # Logging utilities
├── trpc-client.ts        # tRPC client for API calls
├── types/                # Domain types re-exported by types.ts
├── domain/               # News and course filters, calendar ranges
├── api/
│   ├── index.ts          # NLobbyApi facade and session persistence
│   ├── news/             # Flight, HTML and unread news parsing
│   ├── parsers/          # Schooling and designated school HTML
│   └── secure-portal.ts  # Browser-backed student portal access
├── auth/                 # Browser login, NextAuth and status formatting
├── cli/                  # Commander commands and terminal formatters
└── mcp/
    ├── index.ts          # Application dependencies and stdio transport
    ├── server.ts         # MCP protocol handlers
    ├── registry.ts       # Tool and resource registration
    ├── tool.ts           # Schema generation, argument validation and errors
    ├── tools/            # 34 tools in 10 feature modules
    └── resources/        # 5 JSON resources
```

---

## Development

### Scripts

```bash
pnpm run build   # Build (esbuild bundle + tsc type declarations)
pnpm run dev     # Watch mode
pnpm run start   # Start MCP server
pnpm test        # Offline tests with mocks and the MCP in-memory transport
pnpm run lint    # Lint
pnpm run format  # Format
```

### Adding a tool

Use `defineTool` in the matching feature module under `src/mcp/tools/`. Its Zod object determines the public JSON Schema, handler argument types and runtime defaults. Register new feature modules in `tools/index.ts`. Validation and execution errors return `isError: true`. Unknown tool and resource identifiers are protocol errors.

### Security Notes

- CLI cookies are stored in `~/.nlobby/session` (plain text — protect accordingly)
- Treat the session volume, exported cookies, HTTP token and local session files as private.
- Login, schooling, designated school search and student card capture use Puppeteer.
- Debug output can include personal data. Keep it private.

---

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
