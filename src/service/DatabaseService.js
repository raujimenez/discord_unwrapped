const { MongoClient } = require("mongodb");

const DEFAULT_DB_NAME = "discord_unwrapped";

class DatabaseService {
  constructor(dbResourceUrl, dbName = DEFAULT_DB_NAME) {
    this.dbResourceUrl = dbResourceUrl;
    this.dbName = dbName;
    this.connected = false;
    this.client = null;
    this.db = null;
  }

  // Strip credentials before logging a connection string.
  get safeUrl() {
    return String(this.dbResourceUrl).replace(/\/\/[^@/]*@/, "//***@");
  }

  async createConnection() {
    if (this.connected) {
      console.log(`already connected to ${this.safeUrl}`);
      return;
    }
    if (!this.dbResourceUrl) {
      throw new Error("DB_URL is not set; cannot connect to MongoDB");
    }
    this.client = new MongoClient(this.dbResourceUrl);
    await this.client.connect();
    this.db = this.client.db(this.dbName);
    // Unique index on the Discord message id so re-runs never create duplicates.
    await this.db
      .collection("messages")
      .createIndex({ messageId: 1 }, { unique: true });
    await this.db.collection("audit_logs").createIndex({ auditLogId: 1 }, { unique: true });
    this.connected = true;
    console.log(`established connection to ${this.safeUrl}`);
  }

  toMessageDocument(message) {
    return {
      messageId: message.id,
      channelId: message.channelId,
      guildId: message.guildId ?? null,
      authorId: message.author?.id ?? null,
      authorUsername: message.author?.username ?? null,
      content: message.content,
      createdTimestamp: message.createdTimestamp,
      editedTimestamp: message.editedTimestamp ?? null,
      attachments: [...(message.attachments?.values() ?? [])].map((a) => ({
        id: a.id,
        name: a.name,
        url: a.url,
      })),
    };
  }

  // Upserts a single message, keyed on its Discord id.
  async saveMessage(message) {
    return this.saveMessages([message]);
  }

  // Bulk upsert; safe to re-run on the same messages.
  async saveMessages(messages) {
    this.assertConnected();
    const list = [...messages];
    if (list.length === 0) return { upsertedCount: 0, modifiedCount: 0 };
    const ops = list.map((m) => {
      const doc = this.toMessageDocument(m);
      return {
        updateOne: {
          filter: { messageId: doc.messageId },
          update: { $set: doc },
          upsert: true,
        },
      };
    });
    return this.db.collection("messages").bulkWrite(ops, { ordered: false });
  }

  async saveAuditLog(auditLog) {
    this.assertConnected();
    const doc = {
      auditLogId: auditLog.id,
      action: auditLog.action ?? null,
      executorId: auditLog.executor?.id ?? null,
      targetId: auditLog.target?.id ?? null,
      reason: auditLog.reason ?? null,
      createdTimestamp: auditLog.createdTimestamp ?? null,
    };
    return this.db
      .collection("audit_logs")
      .updateOne({ auditLogId: doc.auditLogId }, { $set: doc }, { upsert: true });
  }

  assertConnected() {
    if (!this.connected) {
      throw new Error("DatabaseService is not connected; call createConnection() first");
    }
  }

  async closeConnection() {
    if (this.connected) {
      await this.client.close();
      this.client = null;
      this.db = null;
      this.connected = false;
      console.log(`closed connection to ${this.safeUrl}`);
    } else {
      console.log(`connection is already closed to ${this.safeUrl}`);
    }
  }
}

module.exports = { DatabaseService };
