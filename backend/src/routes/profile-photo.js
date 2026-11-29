import multer from "multer";
import { Track } from "../models/Track.js";
import { User } from "../models/User.js";
import { bad, missing, validId } from "./catalogue.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0 },
}).single("photo");

function detectImage(bytes) {
  if (!bytes || bytes.length < 16) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
      bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) &&
      bytes.toString("ascii", 12, 16) === "IHDR") return "image/png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.readUInt32LE(4) === bytes.length - 8 &&
      bytes.toString("ascii", 8, 15) === "WEBPVP8") return "image/webp";
  return null;
}

async function sendPhoto(res, userId) {
  const user = await User.findById(userId).select("photoMimeType +photoBytes");
  if (!user?.photoBytes || !user.photoMimeType) return missing(res);
  res.set("X-Content-Type-Options", "nosniff").type(user.photoMimeType).send(user.photoBytes);
}

export function registerProfilePhotos(app, auth) {
  const ownPhoto = "/api/users/me/photo";

  app.get(ownPhoto, auth, (req, res) => sendPhoto(res, req.auth.sub));

  app.put(ownPhoto, auth, upload, async (req, res) => {
    const bytes = req.file?.buffer;
    const mimeType = detectImage(bytes);
    if (!mimeType) return bad(res, "Choisis une image JPG, PNG ou WebP valide.");
    const user = await User.findByIdAndUpdate(req.auth.sub, {
      $set: { photoBytes: bytes, photoMimeType: mimeType },
    }, { new: true, runValidators: true });
    if (!user) return missing(res);
    res.json(user.toPublic());
  });

  app.delete(ownPhoto, auth, async (req, res) => {
    const user = await User.findByIdAndUpdate(req.auth.sub, {
      $unset: { photoBytes: 1, photoMimeType: 1 },
    }, { new: true });
    if (!user) return missing(res);
    res.json(user.toPublic());
  });

  app.get("/api/artists/:id/photo", async (req, res) => {
    const ownerId = req.params.id;
    if (!validId(ownerId) || !await Track.exists({ ownerId, publishedAt: { $type: "date" } })) {
      return missing(res);
    }
    return sendPhoto(res, ownerId);
  });
}
