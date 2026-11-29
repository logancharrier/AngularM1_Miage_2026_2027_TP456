import mongoose from "mongoose";
import { signalNotifications } from "../routes/notification-stream.js";

const id = mongoose.Schema.Types.ObjectId;
const schema = new mongoose.Schema({
  userId: { type: id, required: true },
  trackId: { type: id, default: null },
  actorId: { type: id, ref: "User", default: null },
  kind: { type: String, enum: ["invite", "accepted", "share", "version", "reply", "review"], required: true },
  readAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ userId: 1, createdAt: -1 });

export const Notification = mongoose.model("Notification", schema);

export async function notify(userIds, kind, trackId = null, actorId = null) {
  if (userIds.length === 0) return;
  try {
    await Notification.insertMany(userIds.map(userId => ({ userId, kind, trackId, actorId })));
    signalNotifications(userIds);
  } catch (error) {
    console.error("[notifications] Écriture impossible", error.name);
  }
}
