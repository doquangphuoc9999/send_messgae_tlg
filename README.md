# Betting Bill Telegram Monitor

Read-only Node.js/TypeScript service that monitors an authorized logged-in browser session on `https://8xbet345.com`, detects bill-like network/WebSocket/DOM events, stores raw and parsed records in SQLite, deduplicates bills, and sends Telegram notifications.

This project does not automate betting, credentials, captcha, OTP, anti-bot checks, or website writes. If the site asks for login or verification, the browser waits and the service sends an alert.

## Requirements

- Docker and Docker Compose on the server.
- Node.js 22.5+ for local development, because the app uses Node's built-in SQLite API.
- A Telegram bot token from BotFather.
- A Telegram chat, channel, or group ID where the bot can send messages.
- Permission to monitor the logged-in betting account.

## VPS Requirements

- Ubuntu 22.04+ or compatible Linux.
- 1 vCPU and 1-2 GB RAM minimum.
- Persistent disk for `data/`, `browser-profile/`, and `logs/`.
- Outbound HTTPS access to the target site and Telegram API.

## Installation

```bash
cp .env.example .env
nano .env
docker compose build
```

Set at least:

```env
TELEGRAM_BOT_TOKEN=123456:...
TELEGRAM_CHAT_ID=@mmoPdf
TARGET_URL=https://8xbet345.com
DATABASE_PATH=/app/data/app.db
BROWSER_PROFILE_PATH=/app/browser-profile
BROWSER_HEADLESS=false
BROWSER_CHANNEL=chrome
```

The compose file mounts `./data`, `./browser-profile`, and `./logs` into the container.

## Configure Telegram Bot

1. Create a bot with BotFather and copy the token to `TELEGRAM_BOT_TOKEN`.
2. Add the bot to your chat/group/channel. For a public channel or group username such as `@mmoPdf`, put that username directly in `TELEGRAM_CHAT_ID`.
3. If the receiver is a private user, do not use `@username` as `TELEGRAM_CHAT_ID`. Ask that user to send `/start` to the bot, then open `https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getUpdates` and copy `result[].message.chat.id`.
4. Put the channel/group username or numeric private `chat.id` in `TELEGRAM_CHAT_ID`.

## Local Telegram Test

Create a local `.env` file from `.env.example`, then set:

```env
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=@mmoPdf
```

Do not commit `.env`; it is already ignored by `.gitignore`.

Send a sample message without starting the browser monitor:

```bash
npm run test:telegram
```

The test sends:

```text
Test gửi bill thành công
```

If successful, the command prints the Telegram `message_id`, and the message appears in the configured chat/channel/group.

## First-Time Login

The service uses a persistent browser profile. It never enters credentials automatically. `BROWSER_CHANNEL=chrome` uses Google Chrome instead of Playwright's bundled Chromium, which is useful when a site behaves differently in the test Chromium build. Leave `BROWSER_CHANNEL` empty to use bundled Chromium.

Build the image first:

```bash
docker compose build
```

Run login mode:

```bash
docker compose run --rm --service-ports app xvfb-run -a node dist/main.js --login
```

For a VPS, tunnel the remote debugging port to your machine:

```bash
ssh -L 9222:127.0.0.1:9222 user@your-vps
```

Open Chrome locally and visit:

```text
http://127.0.0.1:9222
```

Select the Chromium page, log in manually, complete any captcha/OTP yourself, and leave login mode running until the log says the logged-in session was detected. Stop it with `Ctrl+C`. The session is saved in `./browser-profile`.

## Start 24/7 Service

```bash
docker compose up -d
```

Check status:

```bash
docker compose ps
curl http://127.0.0.1:3000/health
```

## Logs

```bash
docker compose logs -f app
tail -f logs/app.log
```

## Restart

```bash
docker compose restart app
```

The browser profile and SQLite database persist across restarts.

## Backup

Stop the service before copying:

```bash
docker compose stop app
tar -czf bill-monitor-backup.tgz data browser-profile logs .env
docker compose start app
```

Restore by extracting the archive back into the project directory before starting Compose.

## Local Development

```bash
npm install
npm run dev
npm run login
npm run test:parser
npm run test:telegram
npm run lint
npm run build
```

## How Detection Works

- Primary: Playwright listens to XHR/fetch/document responses and WebSocket received frames.
- Fallback: a MutationObserver watches visible DOM text changes.
- Only bill-like messages are stored and parsed.
- Raw events are inserted before parsing, so failed parser cases remain available for debugging.
- If a bill lacks `bill_id`, a stable SHA-256 dedup key is built from account, event, market, selection, odds, stake, time, and raw content.

## Troubleshooting

- `Missing TELEGRAM_BOT_TOKEN`: copy `.env.example` to `.env` and fill required values.
- `Missing TELEGRAM_CHAT_ID`: set a channel/group username like `@mmoPdf` or a numeric private `chat.id`.
- `Bot token is invalid`: check `TELEGRAM_BOT_TOKEN` from BotFather.
- `Chat ID is invalid`: confirm the bot is a member/admin of the target chat/channel/group.
- `private user has not sent /start`: ask the private user to send `/start` to the bot, then call `getUpdates` and use the numeric `chat.id`.
- Browser asks for captcha/OTP: complete it manually. The service will not bypass it.
- Login expires: run login mode again with the same mounted `browser-profile`.
- No bills arrive: check `docker compose logs -f app`, confirm the account is logged in, and inspect `data/app.db` raw events.
- Remote debugging is not reachable: confirm the SSH tunnel is active and Compose maps `127.0.0.1:9222:9222`.
- Telegram does not send: confirm the bot is in the chat and `TELEGRAM_CHAT_ID` is correct.
- Healthcheck fails: inspect `docker compose logs app` and verify `HEALTH_PORT=3000` matches the compose port mapping.
