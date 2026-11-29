import mongoose from "mongoose";

const id = mongoose.Schema.Types.ObjectId;
const schema = new mongoose.Schema({
  trackId: { type: id, required: true },
  versionId: { type: id, required: true },
  authorId: { type: id, ref: "User", required: true },
  parentId: { type: id, default: null },
  text: { type: String, default: "", maxlength: 1200 },
  second: { type: Number, default: null, min: 0, max: 86400 },
  resolved: { type: Boolean, default: false },
  deleted: { type: Boolean, default: false },
}, { timestamps: true });
schema.index({ trackId: 1, versionId: 1, createdAt: 1 });

export const Review = mongoose.model("Review", schema);
