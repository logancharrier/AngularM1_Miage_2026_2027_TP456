import mongoose from "mongoose";

const relation = { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true };
const schema = new mongoose.Schema({
  pair: { type: String, required: true, unique: true },
  requester: { ...relation, index: true },
  recipient: { ...relation, index: true },
  status: { type: String, enum: ["pending", "accepted"], default: "pending" },
}, { timestamps: true });

export const Friendship = mongoose.model("Friendship", schema);
