# Sorbet 🍧

An AI character-companion chat app (in the spirit of Mochichat), powered by Claude.

**Features**
- Chat with characters: streaming replies, *actions in asterisks*, regenerate, long-press/right-click to copy or delete a message
- 3 original starter characters, plus **create your own** (or "Create with AI" from a one-line idea), with emoji or uploaded picture
- **Your persona**: name and bio the characters know about you
- **Bond levels**: Stranger → Acquaintance → Friend → Close Friend → Confidant → Soulmate. Each level-up makes a **memory card**, and the character remembers those moments in later chats
- **Moments** feed: characters post about their day; like and comment, and they reply
- **Diary**: the character writes a private diary entry about you and your chats
- Voice input (mic button, works in Chrome) and optional read-aloud
- Installable on a phone's home screen (Add to Home Screen)
- Backup/restore. All chats are saved in the browser, nothing is stored on the server

## Run locally
```
npm install
set ANTHROPIC_API_KEY=sk-ant-...      (PowerShell: $env:ANTHROPIC_API_KEY="sk-ant-...")
npm start
```
Open http://localhost:3000

## Deploy on Render
1. Put this folder in a GitHub repo (private is fine).
2. On Render: **New → Blueprint** and pick the repo (it reads `render.yaml`), or **New → Web Service** with build `npm install` and start `npm start`.
3. Set environment variables:
   - `ANTHROPIC_API_KEY`: your key from https://console.anthropic.com
   - `APP_PASSWORD`: **strongly recommended**, otherwise anyone with the URL can chat on your credits. Enter the same password in the app under **Me → Settings**.
   - `CLAUDE_MODEL` (optional): defaults to `claude-opus-5-5`. `claude-sonnet-5-5` is about half the price; `claude-haiku-5-5` is much cheaper.
   - `CLAUDE_EFFORT` (optional): `low` (default, fast chat replies) or `medium`.

Free Render instances sleep when idle, so the first message after a while can take ~30 s.

If Claude declines a message, the server's refusal fallback (`fallbacks: "default"`) automatically retries it on another model.
