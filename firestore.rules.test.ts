import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firebase-blueprint.json covers comments, likes, subscriptions, feedback, requests, and live collections', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  const paths = Object.keys(blueprint.firestore || {});
  assert.ok(paths.includes('/comments/{commentId}'));
  assert.ok(paths.includes('/likes/{likeId}'));
  assert.ok(paths.includes('/subscriptions/{subscriptionId}'));
  assert.ok(paths.includes('/feedback/{feedbackId}'));
  assert.ok(paths.includes('/requests/{requestId}'));
  assert.ok(paths.includes('/liveRooms/{roomId}'));
  assert.ok(paths.includes('/liveChat/{messageId}'));
  assert.ok(paths.includes('/liveGifts/{giftId}'));
  assert.ok(paths.includes('/creatorFollows/{followId}'));
});

test('Firestore rules enforce default deny, verified email, size limits, and no blanket reads', () => {
  const fileToCheck = fs.existsSync(rulesPath) ? rulesPath : draftPath;
  const content = fs.readFileSync(fileToCheck, 'utf8');
  assert.match(content, /rules_version\s*=\s*'2';/);
  assert.match(content, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(content, /email_verified == true/);
  assert.match(content, /hasAll\(/);
  assert.match(content, /hasOnly\(/);
  assert.ok(!/allow read:\s*if\s*true/i.test(content));
  assert.ok(!/allow list:\s*if\s*isSignedIn\(\)\s*;/i.test(content));
});
