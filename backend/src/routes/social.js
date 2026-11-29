import { Friendship } from "../models/Friendship.js";
import { Notification, notify } from "../models/Notification.js";
import { Track } from "../models/Track.js";
import { User } from "../models/User.js";
import { bad, literalSearch, missing, pairKey, person, publicAuthorFields, publicTrack, sameId, text, validId } from "./catalogue.js";

import { signalNotifications, streamNotifications } from "./notification-stream.js";

export function registerSocial(app, auth) {
  app.get("/api/people", auth, async (req, res) => {
    if (!text(req.query.q, 100)) return res.json([]);
    const match = literalSearch(req.query.q);
    const users = await User.find({
      _id: { $ne: req.auth.sub }, $or: [{ name: match }, { pseudo: match }],
    }).select("name pseudo bio").sort({ name: 1 }).limit(20);
    res.json(users.map(person));
  });

  app.get("/api/friendships", auth, async (req, res) => {
    const current = req.auth.sub;
    const relations = await Friendship.find({
      $or: [{ requester: current }, { recipient: current }],
    }).sort({ updatedAt: -1 }).populate("requester recipient", "name pseudo bio");
    res.json(relations.filter(link => link.requester && link.recipient).map(link => {
      const outgoing = sameId(link.requester.id, current);
      return { id: link.id, status: link.status, outgoing, person: person(outgoing ? link.recipient : link.requester) };
    }));
  });

  app.post("/api/friendships", auth, async (req, res) => {
    const requester = req.auth.sub;
    const recipient = req.body?.userId;
    if (!validId(recipient) || sameId(requester, recipient)) return bad(res, "Choisissez un autre utilisateur.");
    if (!await User.exists({ _id: recipient })) return missing(res);
    try {
      const link = await Friendship.create({ requester, recipient, pair: pairKey(requester, recipient) });
      await notify([recipient], "invite", null, requester);
      res.status(201).json({ id: link.id });
    } catch (error) {
      if (error.code !== 11000) throw error;
      res.status(409).json({ message: "Une relation existe déjà entre ces comptes." });
    }
  });

  app.patch("/api/friendships/:id", auth, async (req, res) => {
    if (!validId(req.params.id)) return missing(res);
    if (req.body?.status !== "accepted") return bad(res, "Action inconnue.");
    const link = await Friendship.findOneAndUpdate({
      _id: req.params.id, recipient: req.auth.sub, status: "pending",
    }, { $set: { status: "accepted" } }, { new: true });
    if (!link) return missing(res);
    await notify([link.requester], "accepted", null, req.auth.sub);
    res.status(204).end();
  });

  app.delete("/api/friendships/:id", auth, async (req, res) => {
    if (!validId(req.params.id)) return missing(res);
    const current = req.auth.sub;
    const link = await Friendship.findOneAndDelete({
      _id: req.params.id, $or: [{ requester: current }, { recipient: current }],
    });
    if (!link) return missing(res);
    res.status(204).end();
    // The deleted friendship ID invalidates the grants immediately, independently of cleanup.
    Track.updateMany({ "shares.friendshipId": link._id }, {
      $pull: { shares: { friendshipId: link._id } },
    }).catch(error => console.error("[shares] Nettoyage impossible", error.name));
  });

  app.get("/api/friends/activity", auth, async (req, res) => {
    const current = req.auth.sub;
    const friends = await Friendship.find({ status: "accepted", $or: [{ requester: current }, { recipient: current }] });
    const ids = friends.map(link => sameId(link.requester, current) ? link.recipient : link.requester);
    const tracks = await Track.find({ ownerId: { $in: ids }, publishedAt: { $type: "date" } })
      .sort({ publishedAt: -1 }).limit(20).populate("ownerId", publicAuthorFields);
    res.json(tracks.map(publicTrack));
  });

  app.get("/api/notifications/stream", auth, streamNotifications);

  app.get("/api/notifications", auth, async (req, res) => {
    const filter = { userId: req.auth.sub };
    const [items, unread] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1, _id: -1 }).limit(50).populate("actorId", "name pseudo"),
      Notification.countDocuments({ ...filter, readAt: null }),
    ]);
    res.json({ unread, items: items.map(item => ({
      id: item.id, kind: item.kind, trackId: item.trackId, readAt: item.readAt, createdAt: item.createdAt,
      actorName: item.actorId?.pseudo || item.actorId?.name,
    })) });
  });

  app.patch("/api/notifications/read", auth, async (req, res) => {
    const result = await Notification.updateMany({ userId: req.auth.sub, readAt: null }, { $set: { readAt: new Date() } });
    if (result.modifiedCount) signalNotifications([req.auth.sub]);
    res.status(204).end();
  });

  app.patch("/api/notifications/:id/read", auth, async (req, res) => {
    if (!validId(req.params.id)) return missing(res);
    const result = await Notification.updateOne(
      { _id: req.params.id, userId: req.auth.sub }, { $set: { readAt: new Date() } },
    );
    if (!result.matchedCount) return missing(res);
    signalNotifications([req.auth.sub]);
    res.status(204).end();
  });
}
