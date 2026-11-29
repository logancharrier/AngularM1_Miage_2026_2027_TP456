import { Review } from "../models/Review.js";
import { notify } from "../models/Notification.js";
import { bad, missing, person, sameId, text, validId, versionsOf } from "./catalogue.js";

export function reviewInput(body) {
  const message = text(body?.text, 1201);
  const second = body?.second ?? null;
  if (!message || message.length > 1200) return null;
  if (second !== null && (typeof second !== "number" || !Number.isFinite(second) || second < 0 || second > 86400)) {
    return null;
  }
  return { text: message, second: second === null ? null : Math.round(second * 10) / 10 };
}

function hasVersion(req, res, next) {
  if (!versionsOf(req.track).some(version => sameId(version.id, req.params.versionId))) return missing(res);
  req.reviewScope = { trackId: req.track.id, versionId: req.params.versionId };
  next();
}

export function registerReviews(app, auth, loadTrack) {
  const route = "/api/tracks/:id/versions/:versionId/reviews";
  const access = [auth, loadTrack, hasVersion];

  app.get(route, ...access, async (req, res) => {
    const items = await Review.find(req.reviewScope).sort({ createdAt: 1, _id: 1 })
      .populate("authorId", "name pseudo");
    const parentsWithReplies = new Set(items.filter(item => !item.deleted && item.parentId).map(item => String(item.parentId)));
    res.json(items.filter(item => !item.deleted || parentsWithReplies.has(item.id)).map(item => ({
      id: item.id, parentId: item.parentId, text: item.text, second: item.deleted ? null : item.second,
      author: item.authorId && !item.deleted ? person(item.authorId) : null, resolved: item.resolved,
      deleted: item.deleted, createdAt: item.createdAt, edited: item.updatedAt > item.createdAt,
    })));
  });

  app.post(route, ...access, async (req, res) => {
    const values = reviewInput(req.body);
    if (!values) return bad(res, "Saisissez un retour valide de 1 à 1 200 caractères.");
    const parentId = req.body?.parentId ?? null;
    let parent;
    if (parentId !== null) {
      if (!validId(parentId)) return missing(res);
      parent = await Review.findOne({ ...req.reviewScope, _id: parentId, parentId: null, deleted: false });
      if (!parent) return missing(res);
    }
    const item = await Review.create({
      ...req.reviewScope, ...values, authorId: req.auth.sub, parentId, second: parent ? null : values.second,
    });
    if (parent) {
      const recipients = [String(parent.authorId), String(req.track.ownerId)];
      const allowed = [String(req.track.ownerId), ...req.access.shares.map(share => String(share.friendId))];
      await notify([...new Set(recipients)].filter(id => id !== req.auth.sub && allowed.includes(id)), "reply", req.track.id);
    } else if (!req.access.owner) {
      await notify([req.track.ownerId], "review", req.track.id);
    }
    res.status(201).json({ id: item.id });
  });

  app.patch(route + "/:reviewId", ...access, async (req, res) => {
    if (!validId(req.params.reviewId)) return missing(res);
    const filter = { ...req.reviewScope, _id: req.params.reviewId, deleted: false };
    let change;
    if (typeof req.body?.resolved === "boolean") {
      if (!req.access.owner) return missing(res);
      filter.parentId = null;
      change = { resolved: req.body.resolved };
    } else {
      const values = reviewInput({ text: req.body?.text });
      if (!values) return bad(res, "Saisissez un retour valide de 1 à 1 200 caractères.");
      filter.authorId = req.auth.sub;
      change = { text: values.text };
    }
    const result = await Review.updateOne(filter, { $set: change });
    if (!result.matchedCount) return missing(res);
    res.status(204).end();
  });

  app.delete(route + "/:reviewId", ...access, async (req, res) => {
    if (!validId(req.params.reviewId)) return missing(res);
    const result = await Review.updateOne({
      ...req.reviewScope, _id: req.params.reviewId, deleted: false, authorId: req.auth.sub,
    }, { $set: { deleted: true, text: "" } });
    if (!result.matchedCount) return missing(res);
    res.status(204).end();
  });
}
