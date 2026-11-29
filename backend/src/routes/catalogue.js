import mongoose from "mongoose";

export function text(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function literalSearch(value) {
  return new RegExp(text(value, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

export function metadata(body) {
  return {
    title: text(body?.title, 120),
    artist: text(body?.artist, 100),
    description: text(body?.description, 600),
    tags: [...new Set(text(body?.tags, 400).split(",").map(tag => text(tag, 24).toLowerCase()).filter(Boolean))].slice(0, 8),
  };
}

export function filters(query) {
  const filter = {};
  if (text(query.q, 100)) {
    const match = literalSearch(query.q);
    filter.$or = [{ title: match }, { artist: match }, { tags: match }];
  }
  if (text(query.tag, 24)) filter.tags = text(query.tag, 24).toLowerCase();
  return filter;
}

export async function paginate(Model, filter, query, sort, present = item => item) {
  const integer = (value, fallback, maximum) => {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? Math.min(number, maximum) : fallback;
  };
  const page = integer(query.page, 1, 10000);
  const limit = integer(query.limit, 5, 30);
  const [items, total] = await Promise.all([
    Model.find(filter).sort({ ...sort, _id: -1 }).skip((page - 1) * limit).limit(limit),
    Model.countDocuments(filter),
  ]);
  return { items: items.map(present), page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

export const pairKey = (a, b) => [String(a).toLowerCase(), String(b).toLowerCase()].sort().join(":");
export const validId = value => mongoose.isObjectIdOrHexString(value);
export const sameId = (a, b) => a != null && b != null && String(a).toLowerCase() === String(b).toLowerCase();

export function versionsOf(track) {
  return [{ id: track.id, number: 1, note: "", originalName: track.originalName,
    mimeType: track.mimeType, size: track.size, createdAt: track.createdAt, storedName: track.storedName },
  ...(track.versions ?? []).map((version, index) => ({
    id: version.id, number: index + 2, note: version.note, originalName: version.originalName,
    mimeType: version.mimeType, size: version.size, createdAt: version.createdAt, storedName: version.storedName,
  }))];
}

export function publicVersion(version) {
  const { storedName, ...info } = version;
  return info;
}

export const publicAuthorFields = "name pseudo bio photoMimeType";

export function publicAuthor(user) {
  if (!user?.name) return null;
  const author = { id: user.id, name: user.pseudo || user.name, bio: user.bio };
  if (user.photoMimeType) author.photoUrl = `/api/artists/${user.id}/photo`;
  return author;
}

export function publicTrack(track) {
  const version = versionsOf(track).find(item => sameId(item.id, track.publishedVersionId));
  const author = publicAuthor(track.ownerId);
  return {
    id: track.id, title: track.title, artist: track.artist, description: track.description,
    tags: track.tags, publishedAt: track.publishedAt, author,
    version: version && { ...publicVersion(version), note: "" },
  };
}

export function person(user) {
  return { id: user.id, name: user.name, pseudo: user.pseudo, bio: user.bio };
}

export function missing(res) {
  return res.status(404).json({ message: "Ressource introuvable ou accès retiré." });
}

export function bad(res, message) {
  return res.status(400).json({ message });
}
