import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChromeIntentUrl, isFbLiteUserAgent } from './fbLite';

test('isFbLiteUserAgent detects ONLY FB Lite and ignores Messenger and Chrome', () => {
  assert.equal(
    isFbLiteUserAgent(
      'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 [FB_LITE/320.0.0;FBBV/1]'
    ),
    true
  );
  assert.equal(
    isFbLiteUserAgent('Mozilla/5.0 (Linux; Android 12) Facebook Lite/410.0'),
    true
  );
  assert.equal(
    isFbLiteUserAgent('Mozilla/5.0 (Linux; Android 12) FB Lite App'),
    true
  );

  // Messenger, Facebook app, Chrome must NOT trigger FB Lite popup
  assert.equal(
    isFbLiteUserAgent(
      'Mozilla/5.0 (Linux; Android 13) [FBAN/Orca-Android;FBAV/420.0.0.15.109;Messenger]'
    ),
    false
  );
  assert.equal(
    isFbLiteUserAgent(
      'Mozilla/5.0 (Linux; Android 13) [FBAN/FB4A;FBAV/420.0.0.15.109]'
    ),
    false
  );
  assert.equal(
    isFbLiteUserAgent(
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36'
    ),
    false
  );
});

test('buildChromeIntentUrl formats Android Chrome intent URL cleanly', () => {
  assert.equal(
    buildChromeIntentUrl('https://streamwilly-app.vercel.app/movie/123'),
    'intent://streamwilly-app.vercel.app/movie/123#Intent;scheme=https;package=com.android.chrome;end'
  );
  assert.equal(
    buildChromeIntentUrl(),
    'intent://streamwilly-app.vercel.app/#Intent;scheme=https;package=com.android.chrome;end'.replace(
      'app/#',
      'app/#'
    )
  );
});
