const { Client, Intents } = require("discord.js");
const { DatabaseService } = require("./service/DatabaseService");
const client = new Client({
  intents: [
    Intents.FLAGS.GUILDS,
    Intents.FLAGS.GUILD_MESSAGES,
    Intents.FLAGS.GUILD_MESSAGE_REACTIONS,
    Intents.FLAGS.MESSAGE_CONTENT,
  ],
});
require("dotenv").config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const DB_URL = process.env.DB_URL;

const databaseService = new DatabaseService(DB_URL);

const TRIGGER_USER_ID = process.env.TRIGGER_USER_ID;

const channelsScrapped = new Set();
const channelsInProgress = new Set();

client.on("error", console.error);

client.on("ready", async () => {
  console.log(`Logged in as ${client.user.username}`);
  try {
    // single shared connection for the lifetime of the process
    await databaseService.createConnection();
  } catch (err) {
    console.error("could not connect to MongoDB:", err);
    process.exit(1);
  }
});

async function scrapeChannel(message) {
  const messageManager = message.channel.messages;
  let nextSnowflake = message.id;
  let channelMessagesSize = BigInt(0);

  while (true) {
    console.log(`Processing Messages ending at snowflake ${nextSnowflake}`);
    const messages = await messageManager.fetch({
      limit: 100,
      before: nextSnowflake,
    });

    channelMessagesSize += BigInt(messages.size);
    console.log(
      `Successful fetching of ${messages.size} messages with ending snowflake at ${nextSnowflake}, current count at ${channelMessagesSize}`
    );

    if (messages.size === 0) break;

    for (const id of messages.keys()) {
      nextSnowflake = BigInt(nextSnowflake) > BigInt(id) ? id : nextSnowflake;
    }
    // one bulk upsert per batch of up to 100 messages
    await databaseService.saveMessages(messages.values());
  }
  return channelMessagesSize;
}

client.on("messageCreate", async (message) => {
  if (
    !TRIGGER_USER_ID ||
    message.author.id !== TRIGGER_USER_ID ||
    message.content !== "!unwrapped scrape channel"
  ) {
    return;
  }

  const channelId = message.channelId;
  if (channelsScrapped.has(channelId) || channelsInProgress.has(channelId)) {
    console.log(`channelID: ${channelId} already scraped or in progress.`);
    return;
  }

  channelsInProgress.add(channelId);
  try {
    console.log(`channelID: ${channelId} not scraped. Scrapping...`);
    const total = await scrapeChannel(message);
    channelsScrapped.add(channelId); // only after a successful scrape
    console.log(`finished processing messages for channelID: ${channelId}`);
    await message.reply(`finished storing ${total}`);
  } catch (err) {
    console.error(`scrape of channelID ${channelId} failed:`, err);
    await message.reply("scrape failed, check the bot console").catch(console.error);
  } finally {
    channelsInProgress.delete(channelId);
  }
});

async function shutdown() {
  try {
    await databaseService.closeConnection();
  } finally {
    client.destroy();
    process.exit(0);
  }
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

client.login(BOT_TOKEN);
