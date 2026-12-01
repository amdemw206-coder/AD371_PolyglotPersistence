import pg from "pg";
import { MongoClient } from "mongodb";

const { Pool } = pg;

export const pgPool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/polyglot_app",
});

let mongoDb;

export async function getMongoDb() {
  if (mongoDb) return mongoDb;
  const uri = process.env.MONGO_URL || "mongodb://localhost:27017";
  const client = new MongoClient(uri);
  await client.connect();
  mongoDb = client.db(process.env.MONGO_DB || "polyglot_app");
  return mongoDb;
}