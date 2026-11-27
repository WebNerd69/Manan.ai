import mongoose, { Schema, models, model } from "mongoose";

declare global { var __mananMongo: Promise<typeof mongoose> | undefined }
export default async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required");
  global.__mananMongo ??= mongoose.connect(uri, { bufferCommands: false });
  return global.__mananMongo;
}

const base = { userId: { type: String, required: true, index: true }, createdAt: { type: Date, default: Date.now } };
export const User = models.User ?? model("User", new Schema({ clerkId: { type: String, unique: true, index: true }, email: String, name: String, googleTokens: Schema.Types.Mixed, preferences: Schema.Types.Mixed }, { timestamps: true }));
export const Conversation = models.Conversation ?? model("Conversation", new Schema({ ...base, title: String, category: String, language: String, transcript: String, status: String, threadId: String }, { timestamps: true }));
export const Output = models.Output ?? model("Output", new Schema({ ...base, conversationId: { type: Schema.Types.ObjectId, index: true }, category: String, markdown: String, data: Schema.Types.Mixed, agents: [String], status: String }, { timestamps: true }));
export const Task = models.Task ?? model("Task", new Schema({ ...base, conversationId: Schema.Types.ObjectId, title: String, dueAt: Date, status: String, source: String }, { timestamps: true }));
export const Reminder = models.Reminder ?? model("Reminder", new Schema({ ...base, conversationId: Schema.Types.ObjectId, taskId: Schema.Types.ObjectId, title: String, dueAt: Date, status: String, googleEventId: String }, { timestamps: true }));
export const Chat = models.Chat ?? model("Chat", new Schema({ ...base, conversationId: { type: Schema.Types.ObjectId, index: true }, role: String, content: String, citations: [Schema.Types.Mixed] }, { timestamps: true }));
