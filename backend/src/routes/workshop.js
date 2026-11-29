import path from "node:path";
import fs from "node:fs/promises";
import { Track } from "../models/Track.js";
import { User } from "../models/User.js";
import { Friendship } from "../models/Friendship.js";
import { Review } from "../models/Review.js";
import { notify } from "../models/Notification.js";
import {
  bad, filters, metadata, missing, paginate, pairKey, person, publicAuthor, publicAuthorFields, publicTrack, publicVersion, sameId, text, validId, versionsOf,
} from "./catalogue.js";
import { registerReviews } from "./reviews.js";

export async function activeShares(track) {
  const shares = track.shares ?? [];
  if (!shares.length) return [];
  const links = await Friendship.find({ _id: { $in: shares.map(share => share.friendshipId) }, status: "accepted" });
  const pairs = new Map(links.map(link => [link.id, link.pair]));
  return shares.filter(share => pairs.get(String(share.friendshipId)) === pairKey(track.ownerId, share.friendId));
}

export async function workshopAccess(track, userId) {
  if (!track) return null;
  if (sameId(track.ownerId, userId)) return { owner: true, shares: await activeShares(track) };
  const matches = track.shares?.filter(share => sameId(share.friendId, userId)) ?? [];
  if (!matches.length) return null;
  const shares = await activeShares(track);
  const share = shares.find(item => sameId(item.friendId, userId));
  return share ? { owner: false, shares, share } : null;
}

async function loadTrack(req, res, next) {
  if (!validId(req.params.id)) return missing(res);
  const track = await Track.findById(req.params.id);
  const access = await workshopAccess(track, req.auth.sub);
  if (!access) return missing(res);
  req.track = track;
  req.access = access;
  next();
}

async function ownedTrack(req, res, next) {
  if (!validId(req.params.id)) return missing(res);
  req.track = await Track.findOne({ _id: req.params.id, ownerId: req.auth.sub });
  if (!req.track) return missing(res);
  next();
}

function removeFile(uploads, name) {
  return fs.unlink(path.join(uploads, name)).catch(error => {
    if (error.code !== "ENOENT") console.error("[audio] Nettoyage impossible", error.code);
  });
}

const audioFields = track => track.select("+storedName");

function sendAudio(res, next, uploads, version, download) {
  if (!version?.storedName) return missing(res);
  res.set("Cache-Control", "private, no-store");
  res.set("X-Content-Type-Options", "nosniff");
  if (download) res.attachment(version.originalName);
  res.type(version.mimeType);
  res.sendFile(version.storedName, { root: uploads, cacheControl: false }, error => {
    if (error) next(error);
  });
}

function trackAudio(app, auth, uploads) {
  app.get("/api/catalogue/:id", async (req, res) => {
    if (!validId(req.params.id)) return missing(res);
    const track = await Track.findOne({ _id: req.params.id, publishedAt: { $type: "date" } })
      .populate("ownerId", publicAuthorFields);
    if (!track) return missing(res);
    res.set("Cache-Control", "no-store").json(publicTrack(track));
  });

  app.get("/api/catalogue/:id/versions/:versionId/audio", async (req, res, next) => {
    if (!validId(req.params.id) || !validId(req.params.versionId)) return missing(res);
    const track = await audioFields(Track.findOne({
      _id: req.params.id, publishedVersionId: req.params.versionId, publishedAt: { $type: "date" },
    }));
    if (!track) return missing(res);
    const version = versionsOf(track).find(item => sameId(item.id, req.params.versionId));
    sendAudio(res, next, uploads, version, req.query.download === "1");
  });

  app.get("/api/tracks/:id/versions/:versionId/audio", auth, async (req, res, next) => {
    if (!validId(req.params.id) || !validId(req.params.versionId)) return missing(res);
    const track = await audioFields(Track.findById(req.params.id));
    if (!await workshopAccess(track, req.auth.sub)) return missing(res);
    const version = versionsOf(track).find(item => sameId(item.id, req.params.versionId));
    sendAudio(res, next, uploads, version, req.query.download === "1");
  });
}

export function registerWorkshop(app, auth, upload, uploads) {
  app.get("/api/catalogue", async (req, res) => {
    const page = await paginate(
      Track, { ...filters(req.query), publishedAt: { $type: "date" } },
      req.query, { publishedAt: -1 },
    );
    await Track.populate(page.items, { path: "ownerId", select: publicAuthorFields });
    res.set("Cache-Control", "no-store").json({ ...page, items: page.items.map(publicTrack) });
  });

  app.get("/api/artists/:id", async (req, res) => {
    const ownerId = req.params.id;
    if (!validId(ownerId)) return missing(res);
    const [user, page] = await Promise.all([
      User.findById(ownerId).select(publicAuthorFields),
      paginate(Track, { ownerId, publishedAt: { $type: "date" } }, req.query, { publishedAt: -1 }),
    ]);
    const artist = publicAuthor(user);
    if (!artist || !page.total) return missing(res);
    const items = page.items.map(track => ({ ...publicTrack(track), author: artist }));
    res.json({ artist, tracks: { ...page, items } });
  });

  app.get("/api/shared", auth, async (req, res) => {
    const current = req.auth.sub;
    const links = await Friendship.find({ status: "accepted", $or: [{ requester: current }, { recipient: current }] });
    const ids = links.map(link => link._id);
    const tracks = await Track.find({ shares: { $elemMatch: { friendId: current, friendshipId: { $in: ids } } } })
      .populate("ownerId", "name pseudo bio").sort({ updatedAt: -1 });
    res.json(tracks.filter(track => track.ownerId).map(track => {
      const share = track.shares.find(item => sameId(item.friendId, current) && ids.some(id => sameId(id, item.friendshipId)));
      const latest = versionsOf(track).at(-1);
      return {
        id: track.id, title: track.title, artist: track.artist, tags: track.tags, author: person(track.ownerId),
        message: share.message, sharedAt: share.createdAt, latestVersion: latest.number,
        hasNewVersion: !sameId(latest.id, share.seenVersionId),
      };
    }));
  });

  trackAudio(app, auth, uploads);

  app.get("/api/tracks/:id", auth, loadTrack, async (req, res) => {
    const { track, access } = req;
    const versions = versionsOf(track).map(publicVersion);
    const users = access.owner
      ? await User.find({ _id: { $in: access.shares.map(item => item.friendId) } }).select("name pseudo bio")
      : [];
    const people = new Map(users.map(user => [user.id, person(user)]));
    res.set("Cache-Control", "no-store").json({
      ...track.toPublic(), canManage: access.owner, versions, message: access.share?.message,
      shares: access.owner ? access.shares.map(share => ({
        person: people.get(String(share.friendId)), message: share.message, createdAt: share.createdAt,
      })).filter(share => share.person) : [],
    });
  });

  app.patch("/api/tracks/:id/seen", auth, loadTrack, async (req, res) => {
    const { share } = req.access;
    const versionId = req.body?.versionId;
    if (!versionsOf(req.track).some(version => sameId(version.id, versionId))) return missing(res);
    if (share) await Track.updateOne({
      _id: req.track.id, shares: { $elemMatch: { friendId: share.friendId, friendshipId: share.friendshipId } },
    }, { $set: { "shares.$.seenVersionId": versionId } });
    res.status(204).end();
  });

  app.patch("/api/tracks/:id", auth, ownedTrack, async (req, res) => {
    const values = metadata(req.body);
    if (!values.title) return bad(res, "Le titre est obligatoire.");
    const result = await Track.updateOne({ _id: req.track.id }, { $set: values }, { runValidators: true });
    if (!result.matchedCount) return missing(res);
    res.status(204).end();
  });

  app.patch("/api/tracks/:id/publication", auth, ownedTrack, async (req, res) => {
    const versionId = req.body?.versionId;
    if (versionId !== null && !versionsOf(req.track).some(version => sameId(version.id, versionId))) {
      return bad(res, "Choisissez une version de cette maquette.");
    }
    const result = await Track.updateOne({ _id: req.track.id }, {
      $set: { publishedVersionId: versionId, publishedAt: versionId ? new Date() : null },
    });
    if (!result.matchedCount) return missing(res);
    res.status(204).end();
  });

  app.post("/api/tracks/:id/versions", auth, ownedTrack, upload.single("audio"), async (req, res) => {
    if (!req.file) return bad(res, "Fichier audio requis");
    if (req.file.size === 0) {
      await removeFile(uploads, req.file.filename);
      return bad(res, "Le fichier audio est vide.");
    }
    const version = {
      note: text(req.body?.note, 600), originalName: req.file.originalname, storedName: req.file.filename,
      mimeType: req.file.mimetype, size: req.file.size,
    };
    let track;
    try {
      track = await Track.findOneAndUpdate({
        _id: req.track.id, "versions.28": { $exists: false },
      }, { $push: { versions: version } }, { new: true, runValidators: true });
    } catch (error) {
      await removeFile(uploads, req.file.filename);
      throw error;
    }
    if (!track) {
      await removeFile(uploads, req.file.filename);
      return res.status(409).json({ message: "La maquette est indisponible ou contient déjà 30 versions." });
    }
    await notify((await activeShares(track)).map(share => share.friendId), "version", track.id);
    res.status(201).json(publicVersion(versionsOf(track).at(-1)));
  });

  app.post("/api/tracks/:id/shares", auth, ownedTrack, async (req, res) => {
    const friendId = req.body?.friendId;
    if (!validId(friendId)) return bad(res, "Choisissez un ami.");
    const link = await Friendship.findOne({ pair: pairKey(req.auth.sub, friendId), status: "accepted" });
    if (!link) return missing(res);
    const result = await Track.updateOne({
      _id: req.track.id,
      shares: { $not: { $elemMatch: { friendId, friendshipId: link._id } } },
    }, { $push: { shares: { friendId, friendshipId: link._id, message: text(req.body?.message, 400) } } });
    if (!result.modifiedCount) return res.status(409).json({ message: "Ce partage existe déjà ou la maquette a été supprimée." });
    await notify([friendId], "share", req.track.id);
    res.status(204).end();
  });

  app.delete("/api/tracks/:id/shares/:friendId", auth, ownedTrack, async (req, res) => {
    if (!validId(req.params.friendId)) return missing(res);
    await Track.updateOne({ _id: req.track.id }, { $pull: { shares: { friendId: req.params.friendId } } });
    res.status(204).end();
  });

  app.delete("/api/tracks/:id", auth, async (req, res) => {
    if (!validId(req.params.id)) return missing(res);
    const track = await audioFields(Track.findOneAndDelete({ _id: req.params.id, ownerId: req.auth.sub }));
    if (!track) return missing(res);
    await Promise.all([
      ...versionsOf(track).map(version => removeFile(uploads, version.storedName)),
      Review.deleteMany({ trackId: track.id }),
    ]);
    res.status(204).end();
  });

  registerReviews(app, auth, loadTrack);
}
