import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import mongoose from "mongoose";
import { Friendship } from "../src/models/Friendship.js";
import { literalSearch, metadata, pairKey, publicTrack, versionsOf } from "../src/routes/catalogue.js";
import { reviewInput } from "../src/routes/reviews.js";
import { Track } from "../src/models/Track.js";

test("La recherche traite les caractères spéciaux comme du texte", () => {
  const pattern = literalSearch("  Ro.ck[1]+  ");
  assert.equal(pattern.test("ro.ck[1]+"), true);
  assert.equal(pattern.test("rock11"), false);
});

test("Les tags sont normalisés, dédupliqués et bornés", () => {
  assert.deepEqual(metadata({ title: "  Demo ", tags: " INDIE, indie, , Rock, live" }), {
    title: "Demo", artist: "", description: "", tags: ["indie", "rock", "live"],
  });
  assert.equal(metadata({ tags: "a,b,c,d,e,f,g,h,i" }).tags.length, 8);
});

test("Une piste existante possède une V1 et reste privée par défaut", () => {
  const track = new Track({ originalName: "demo.mp3", storedName: "secret.mp3" });
  assert.equal(track.publishedVersionId, null);
  assert.equal(versionsOf(track)[0].id, track.id);
  assert.equal(versionsOf(track)[0].number, 1);
  track.versions.push({ note: "Interne", originalName: "v2.mp3", storedName: "secret2.mp3" });
  track.publishedVersionId = track.versions[0]._id;
  const item = publicTrack(track);
  assert.equal(item.version.number, 2);
  assert.equal(item.version.note, "");
  assert.equal(Object.hasOwn(item.version, "storedName"), false);
  assert.equal(Object.hasOwn(item, "versions"), false);
});

test("Une invitation dans chaque sens désigne le même couple", () => {
  assert.equal(pairKey("bA", "Aa"), pairKey("aa", "ba"));
});

test("Un retour général, un retour à 0:00 et un temps invalide restent distincts", () => {
  assert.deepEqual(reviewInput({ text: "  Couplet " }), { text: "Couplet", second: null });
  assert.deepEqual(reviewInput({ text: " Début ", second: 0 }), { text: "Début", second: 0 });
  assert.deepEqual(reviewInput({ text: " Repère ", second: 42.13 }), { text: "Repère", second: 42.1 });
  for (const second of [-1, "42", 86401, Infinity]) assert.equal(reviewInput({ text: "Avis", second }), null);
  assert.equal(reviewInput({ text: " " }), null);
});

const uri = process.env.TP4_TEST_MONGODB_URI;

test("Deux musiciens, un visiteur et le cycle complet d’une maquette", { skip: !uri }, async t => {
  const dbName = `tp4_test_${new mongoose.Types.ObjectId()}`;
  const uploads = await mkdtemp(path.join(tmpdir(), "tp4-audio-"));
  process.env.UPLOAD_DIR = uploads;
  t.after(() => rm(uploads, { force: true, recursive: true }));
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  await Friendship.init();
  const { createApp } = await import("../src/app.js");
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function call(endpoint, { token, method = "GET", body, status = 200, range } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (range) headers.Range = range;
    if (body && !(body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(body);
    }
    const response = await fetch(base + endpoint, { method, headers, body });
    assert.equal(response.status, status, `${method} ${endpoint}`);
    if (status === 204) return null;
    if (response.headers.get("content-type")?.includes("application/json")) return response.json();
    return { headers: response.headers, bytes: Buffer.from(await response.arrayBuffer()) };
  }

  const register = (name, email) => call("/auth/register", {
    method: "POST", body: { name, email, password: "TP4-test89!" }, status: 201,
  });
  const alice = await register("Alice", "alice@example.test");
  const bob = await register("Bob", "bob@example.test");
  const carol = await register("Carol", "carol@example.test");
  const a = alice.token;
  await call("/users/me", { token: a, method: "PUT", body: { name: "Alice", pseudo: "Alice Studio", bio: "Guitare et arrangements." } });
  const b = bob.token;
  const c = carol.token;
  const bobId = bob.user.id;
  const v1Bytes = await readFile(new URL("../../frontend-starter/fichiers-audio-de-test/song1.mp3", import.meta.url));
  const v2Bytes = await readFile(new URL("../../frontend-starter/fichiers-audio-de-test/song2.mp3", import.meta.url));
  const audioUpload = (bytes, name, fields) => {
    const body = new FormData();
    body.append("audio", new Blob([bytes], { type: "audio/mpeg" }), name);
    for (const [key, value] of Object.entries(fields)) body.append(key, value);
    return body;
  };

  const profile = await call("/users/me", { token: b, method: "PUT", body: { name: "Bob", pseudo: "Bob Bass", bio: "Bassiste" } });
  assert.equal(profile.pseudo, "Bob Bass");
  const people = await call("/people?q=bob%20bass", { token: a });
  assert.deepEqual(people, [{ id: bobId, name: "Bob", pseudo: "Bob Bass", bio: "Bassiste" }]);
  assert.equal((await call("/auth/login", {
    method: "POST", body: { email: "bob@example.test", password: "TP4-test89!" },
  })).user.id, bobId);

  const photo = "/users/me/photo";
  const alicePhoto = `/artists/${alice.user.id}/photo`;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2QAAAAASUVORK5CYII=", "base64");
  const photoForm = bytes => {
    const form = new FormData();
    form.append("photo", new Blob([bytes], { type: "image/png" }), "profil.png");
    return form;
  };
  await call(photo, { status: 401 });
  await call(photo, { token: a, method: "PUT", body: photoForm(Buffer.from("contenu texte")), status: 400 });
  await call(photo, { token: a, method: "PUT", body: photoForm(Buffer.alloc(2 * 1024 * 1024 + 1)), status: 400 });
  const updatedProfile = await call(photo, { token: a, method: "PUT", body: photoForm(png) });
  assert.equal(updatedProfile.hasPhoto, true);
  assert.equal(Object.hasOwn(updatedProfile, "photoBytes"), false);
  const ownImage = await call(photo, { token: a });
  assert.equal(ownImage.headers.get("content-type"), "image/png");
  assert.equal(ownImage.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(ownImage.bytes, png);
  await call(photo, { token: b, status: 404 });
  await call(alicePhoto, { status: 404 });

  const track = await call("/tracks", { token: a, method: "POST", status: 201, body: audioUpload(v1Bytes, "v1.mp3", {
    title: "Au Large", artist: "Alice", description: "Travail en cours", tags: " Indie, guitare, indie ",
  }) });
  const endpoint = `/tracks/${track.id}`;
  const catalogue = `/catalogue/${track.id}`;
  const artistPage = `/artists/${alice.user.id}`;
  const v1 = `/versions/${track.id}`;
  assert.equal(track.publishedVersionId, null);
  assert.equal((await call("/tracks?visibility=private&q=large", { token: a })).total, 1);
  assert.equal((await call("/tracks?visibility=public", { token: a })).total, 0);
  assert.equal((await call("/tracks", { token: c })).total, 0);
  await call(catalogue, { status: 404 });
  await call(artistPage, { status: 404 });
  await call("/artists/identifiant-invalide", { status: 404 });
  await call(endpoint + "/audio", { token: b, status: 404 });
  await call(endpoint + v1 + "/audio", { token: c, status: 404 });
  await call(endpoint + v1 + "/reviews", { status: 401 });
  await call(endpoint + "/shares", { token: a, method: "POST", body: { friendId: bobId }, status: 404 });

  const invite = async () => call("/friendships", { token: a, method: "POST", body: { userId: bobId }, status: 201 });
  await call("/notifications/stream", { status: 401 });
  const streamAbort = new AbortController();
  const stream = await fetch(base + "/notifications/stream", {
    headers: { Authorization: `Bearer ${b}` }, signal: AbortSignal.any([streamAbort.signal, AbortSignal.timeout(5000)]),
  });
  assert.equal(stream.status, 200);
  assert.match(stream.headers.get("content-type"), /^text\/event-stream/);
  const events = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  let invitation;
  try {
    assert.match((await events.read()).value, /data: refresh/);
    invitation = await invite();
    assert.match((await events.read()).value, /data: refresh/);
    const inbox = await call("/notifications", { token: b });
    assert.equal(inbox.items[0].actorName, "Alice Studio");
    assert.equal(inbox.items[0].kind, "invite");
    assert.ok(Number.isFinite(Date.parse(inbox.items[0].createdAt)));
    assert.deepEqual((await call("/notifications", { token: c })).items, []);
    await call("/notifications/read", { token: b, method: "PATCH", status: 204 });
    assert.match((await events.read()).value, /data: refresh/);
  } finally {
    streamAbort.abort();
  }
  await call("/friendships", { token: b, method: "POST", body: { userId: alice.user.id }, status: 409 });
  await call(`/friendships/${invitation.id}`, { token: a, method: "PATCH", body: { status: "accepted" }, status: 404 });
  await call(`/friendships/${invitation.id}`, { token: b, method: "PATCH", body: { status: "accepted" }, status: 204 });

  const share = async () => call(endpoint + "/shares", {
    token: a, method: "POST", body: { friendId: bobId, message: "Ton avis sur le refrain ?" }, status: 204,
  });
  await share();
  await call(endpoint + "/shares", { token: a, method: "POST", body: { friendId: bobId }, status: 409 });
  let received = await call("/shared", { token: b });
  assert.equal(received[0].author.id, alice.user.id);
  assert.equal(received[0].message, "Ton avis sur le refrain ?");
  assert.equal(received[0].hasNewVersion, true);
  await call(endpoint + "/seen", { token: b, method: "PATCH", body: { versionId: track.id }, status: 204 });
  received = await call("/shared", { token: b });
  assert.equal(received[0].hasNewVersion, false);
  const audio = await call(endpoint + v1 + "/audio?download=1", { token: b, range: "bytes=0-39", status: 206 });
  assert.equal(audio.headers.get("cache-control"), "private, no-store");
  assert.match(audio.headers.get("content-disposition"), /^attachment/);
  assert.deepEqual(audio.bytes, v1Bytes.subarray(0, 40));
  const detail = await call(endpoint, { token: b });
  assert.equal(detail.canManage, false);
  assert.equal(detail.versions[0].id, track.id);
  assert.equal(Object.hasOwn(detail.versions[0], "storedName"), false);
  assert.deepEqual(detail.shares, []);

  const reviews1 = endpoint + v1 + "/reviews";
  const item = await call(reviews1, { token: b, method: "POST", body: { text: "Entrée de la voix", second: 42 }, status: 201 });
  const reply = await call(reviews1, { token: a, method: "POST", body: { text: "Je corrige.", parentId: item.id }, status: 201 });
  await call(reviews1 + "/" + item.id, { token: b, method: "PATCH", body: { resolved: true }, status: 404 });
  await call(reviews1 + "/" + item.id, { token: a, method: "PATCH", body: { resolved: true }, status: 204 });
  await call(reviews1 + "/" + reply.id, { token: b, method: "DELETE", status: 404 });
  await call(reviews1 + "/" + item.id, { token: b, method: "PATCH", body: { text: "Entrée vocale" }, status: 204 });
  const comments = await call(reviews1, { token: a });
  assert.equal(comments[0].text, "Entrée vocale");
  assert.equal(comments[0].second, 42);
  assert.equal(comments[0].resolved, true);
  assert.equal(comments[1].parentId, item.id);
  assert.equal(Object.hasOwn(comments[0].author, "email"), false);

  const publication = async versionId => call(endpoint + "/publication", {
    token: a, method: "PATCH", body: { versionId }, status: 204,
  });
  await publication(track.id);
  const publicItem = (await call("/catalogue?q=large&tag=indie")).items[0];
  assert.equal(publicItem.version.number, 1);
  assert.equal(publicItem.artist, "Alice");
  assert.deepEqual(publicItem.author, {
    id: alice.user.id, name: "Alice Studio", bio: "Guitare et arrangements.", photoUrl: "/api" + alicePhoto,
  });
  assert.deepEqual((await call(alicePhoto)).bytes, png);
  const removedPhoto = await call(photo, { token: a, method: "DELETE" });
  assert.equal(removedPhoto.hasPhoto, false);
  await call(alicePhoto, { status: 404 });
  assert.equal(Object.hasOwn((await call(catalogue)).author, "photoUrl"), false);
  await call(photo, { token: a, method: "PUT", body: photoForm(png) });
  assert.deepEqual((await call(catalogue)).author, publicItem.author);
  const privateDraft = await call("/tracks", {
    token: a, method: "POST", status: 201,
    body: audioUpload(v1Bytes, "draft.mp3", { title: "Prise privée" }),
  });
  const profilePage = await call(artistPage);
  assert.deepEqual(profilePage.artist, publicItem.author);
  assert.deepEqual(profilePage.tracks.items.map(track => track.id), [track.id]);
  assert.equal(profilePage.tracks.total, 1);
  const nextArtistPage = await call(artistPage + "?page=2&limit=1");
  assert.deepEqual(nextArtistPage.tracks.items, []);
  assert.equal(nextArtistPage.tracks.total, 1);
  await call(`/tracks/${privateDraft.id}`, { token: a, method: "DELETE", status: 204 });
  assert.equal((await call("/catalogue?q=large&tag=jazz")).total, 0);
  assert.equal((await call("/friends/activity", { token: b }))[0].author.id, alice.user.id);
  assert.deepEqual((await call(catalogue + v1 + "/audio")).bytes, v1Bytes);
  const version = await call(endpoint + "/versions", {
    token: a, method: "POST", status: 201, body: audioUpload(v2Bytes, "v2.mp3", { note: "Mix révisé" }),
  });
  assert.equal(version.number, 2);
  assert.equal(version.note, "Mix révisé");
  assert.equal((await call("/shared", { token: b }))[0].hasNewVersion, true);
  const v2 = `/versions/${version.id}`;
  await call(catalogue + v2 + "/audio", { status: 404 });
  assert.deepEqual(await call(endpoint + v2 + "/reviews", { token: b }), []);
  await call(endpoint + v2 + "/reviews", { token: b, method: "POST", body: { text: "Test", parentId: item.id }, status: 404 });
  await call(endpoint, { token: a, method: "PATCH", body: { title: "Au Grand Large", artist: "Alice", tags: "indie" }, status: 204 });
  await publication(version.id);
  assert.equal((await call(catalogue)).title, "Au Grand Large");
  assert.equal((await call(catalogue)).version.note, "");
  await call(catalogue + v1 + "/audio", { status: 404 });

  const notices = await call("/notifications", { token: b });
  for (const kind of ["invite", "share", "reply", "version"]) assert.ok(notices.items.some(notice => notice.kind === kind));
  const noticeId = notices.items[0].id;
  await call(`/notifications/${noticeId}/read`, { token: c, method: "PATCH", status: 404 });
  await call(`/notifications/${noticeId}/read`, { token: b, method: "PATCH", status: 204 });
  assert.equal((await call("/notifications", { token: b })).unread, notices.unread - 1);
  await call("/notifications/read", { token: b, method: "PATCH", status: 204 });
  assert.equal((await call("/notifications", { token: b })).unread, 0);

  await call(endpoint + "/shares/" + bobId, { token: a, method: "DELETE", status: 204 });
  await call(endpoint + v1 + "/audio", { token: b, status: 404 });
  await call(reviews1, { token: b, status: 404 });
  assert.deepEqual(await call("/shared", { token: b }), []);
  assert.deepEqual((await call(catalogue + v2 + "/audio")).bytes, v2Bytes);
  await share();
  await call(`/friendships/${invitation.id}`, { token: b, method: "DELETE", status: 204 });
  await call(endpoint, { token: b, status: 404 });
  const newInvitation = await invite();
  await call(`/friendships/${newInvitation.id}`, { token: b, method: "PATCH", body: { status: "accepted" }, status: 204 });
  await call(endpoint, { token: b, status: 404 });
  await share();
  await call(endpoint + v1 + "/reviews/" + item.id, { token: b, method: "DELETE", status: 204 });
  const remaining = await call(reviews1, { token: b });
  assert.equal(remaining[0].deleted, true);
  assert.equal(remaining[1].text, "Je corrige.");

  await publication(null);
  await call(artistPage, { status: 404 });
  await call(alicePhoto, { status: 404 });
  await call(catalogue + v2 + "/audio", { status: 404 });
  await call(endpoint, { token: b, method: "DELETE", status: 404 });
  await call(endpoint, { token: a, method: "DELETE", status: 204 });
  await call(endpoint, { token: a, status: 404 });
  assert.deepEqual(await readdir(uploads), []);
});
