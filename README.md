# Sorbet 🍧

An AI character-companion chat app (in the spirit of Mochichat), powered by NanoGPT (any model they offer).

**Features**
- SillyTavern-style chat: swipes (‹ › or swipe with a finger), edit/copy/delete any message, Continue, Impersonate, Stop, Author's Note, generation settings (temperature, length, context, top P, custom system prompt), `{{char}}`/`{{user}}` macros
- Import SillyTavern / Chub character cards (PNG or JSON, V2/V3), with alternate greetings as swipes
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
$env:NANOGPT_API_KEY="your-nanogpt-key"
npm start
```
Open http://localhost:3000

## Deploy on Render
1. Render: **New → Blueprint**, pick this repo (it reads `render.yaml`).
2. Fill in:
   - `NANOGPT_API_KEY`: your key from nano-gpt.com (Account / API).
   - `APP_PASSWORD`: any password. Enter the same one in the app under **Me → Settings**, so nobody else can use your credits.
   - `NANOGPT_MODEL` (optional): default model, `z-ai/glm-5.3`. You can also pick a model per device in the app under **Me → Settings → AI model**. Full list: https://api.nano-gpt.com/api/v1/models

Free Render instances sleep when idle, so the first message after a while can take ~30 s.
