import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVE_GIFT_CATALOG,
  MAX_LIVE_GUESTS,
  buildJitsiEmbedUrl,
  canUserGoLive,
  clampLiveGuests,
  createJitsiRoomName,
  formatViewerCount,
} from './liveStream';

test('Go Live is FREE for everyone right now (0 Followers + Level 1 allowed)', () => {
  // TODO: Rudisha limit ya 20 Followers na Level 2 baadae
  // const blockedLowFollowers = canUserGoLive({ followersCount: 7, level: 2 });
  // assert.equal(blockedLowFollowers.eligible, false);
  // assert.equal(
  //   blockedLowFollowers.lockedMessage,
  //   'Unahitaji Followers 20 na Level 2 kwenda Live. Una Followers 7 sasa.'
  // );
  //
  // const blockedLowLevel = canUserGoLive({ followersCount: 25, level: 1 });
  // assert.equal(blockedLowLevel.eligible, false);
  // assert.equal(
  //   blockedLowLevel.lockedMessage,
  //   'Unahitaji Followers 20 na Level 2 kwenda Live. Una Followers 25 sasa.'
  // );

  const freeUser = canUserGoLive({ followersCount: 0, level: 1 });
  assert.equal(freeUser.eligible, true);
  assert.equal(freeUser.missingFollowers, 0);
  assert.equal(freeUser.missingLevel, 0);

  const allowed = canUserGoLive({ followersCount: 20, level: 2 });
  assert.equal(allowed.eligible, true);
  assert.equal(allowed.missingFollowers, 0);
  assert.equal(allowed.missingLevel, 0);
});

test('createJitsiRoomName produces StreamWilly-[username]-[4digits]', () => {
  const fixed = createJitsiRoomName('@Amina Live!', 4821);
  assert.equal(fixed, 'StreamWilly-AminaLive-4821');

  const generated = createJitsiRoomName('juma_tz');
  assert.match(generated, /^StreamWilly-juma_tz-\d{4}$/);
});

test('buildJitsiEmbedUrl uses meet.jit.si with viewer mute enforcement and hidden Jitsi UI flags', () => {
  const viewerUrl = buildJitsiEmbedUrl({
    roomName: 'StreamWilly-amina-1234',
    displayName: 'Viewer',
    startWithAudioMuted: true,
    startWithVideoMuted: true,
  });
  assert.ok(viewerUrl.startsWith('https://meet.jit.si/StreamWilly-amina-1234#'));
  assert.ok(viewerUrl.includes('config.startWithAudioMuted=true'));
  assert.ok(viewerUrl.includes('config.startWithVideoMuted=true'));
  assert.ok(viewerUrl.includes('interfaceConfig.SHOW_JITSI_WATERMARK=false'));
  assert.ok(viewerUrl.includes('interfaceConfig.SHOW_CHROME_EXTENSION_BANNER=false'));
  assert.ok(viewerUrl.includes('interfaceConfig.MOBILE_APP_PROMO=false'));
  assert.ok(viewerUrl.includes('config.toolbarButtons=[]'));
});

test('formatViewerCount and guest clamping follow TikTok Live limits', () => {
  assert.equal(formatViewerCount(1200), '1.2K');
  assert.equal(formatViewerCount(840), '840');
  assert.equal(formatViewerCount(2000), '2K');
  assert.equal(LIVE_GIFT_CATALOG.map((g) => g.key).join(','), 'rose,lion,crown');

  const tenGuests = Array.from({ length: 10 }, (_, idx) => ({
    id: `g-${idx}`,
    username: `guest${idx}`,
    displayName: `Guest ${idx}`,
    avatarUrl: '/icon-192.png',
    cameraOn: false,
    micMuted: true,
  }));
  assert.equal(clampLiveGuests(tenGuests).length, MAX_LIVE_GUESTS);
});
