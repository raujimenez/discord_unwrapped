# discord_unwrapped

Simple Discord scraper that reads a channel's message history and stores it in MongoDB.
Messages are upserted by Discord message id (unique index), so re-running a scrape never creates duplicates.

## Setup

1. Create a bot in the [Discord Developer Portal](https://discord.com/developers/applications) and invite it to your server.
2. Copy `template.env` to `.env` and fill it in:

   | Variable | Purpose |
   | --- | --- |
   | `BOT_TOKEN` | Discord bot token |
   | `MONGO_INITDB_ROOT_USERNAME` / `MONGO_INITDB_ROOT_PASSWORD` | Root credentials for the MongoDB container (used by `docker-compose.yml`) |
   | `TRIGGER_USER_ID` | Discord user id (not username) allowed to send the scrape command |
   | `DB_URL` | MongoDB connection string used by the scraper, e.g. `mongodb://root:<password>@127.0.0.1:27017/?authSource=admin` |

   If the MongoDB password contains special characters (`@ : / ? # % ...`), URL-encode them in `DB_URL` (e.g. `p@ss` becomes `p%40ss`).

3. Bot requirements:
   - Privileged gateway intent: **Message Content** (enable it in the Developer Portal under Bot).
   - Channel permissions: **View Channel** and **Read Message History** in every channel you want to scrape.
   - The scraper also uses the Guilds, Guild Messages and Guild Message Reactions intents.

## Run

Requires Node.js 20.19 or newer (the `mongodb` driver needs it).

```sh
docker compose up -d   # starts MongoDB, bound to 127.0.0.1 only, data in the `mongo-data` volume
npm install
npm start
```

In a channel the bot can read, send `!unwrapped scrape channel` (only the user whose id is `TRIGGER_USER_ID` can do this) to archive that channel.

## Consent and Terms of Service

Archiving a server's messages should be agreed to by its members; tell them what is stored and why, and delete data on request.
Make sure your use complies with the [Discord Developer Terms of Service](https://discord.com/developers/docs/policies-and-agreements/developer-terms-of-service) and Developer Policy, including their rules on storing message content.
Keep the database private: never expose MongoDB publicly and never commit `.env`.
