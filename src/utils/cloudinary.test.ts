import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudinaryUploadUrl,
  getCloudinaryConfig,
  isValidCloudinarySecureUrl,
  parseCloudinaryResponse,
} from './cloudinary';

test('cloudinary — defaults and helpers', async (t) => {
  await t.test('uses ghidrabp, streamwilly_upload, and streamwilly defaults', () => {
    const cfg = getCloudinaryConfig();
    assert.equal(cfg.cloudName, 'ghidrabp');
    assert.equal(cfg.uploadPreset, 'streamwilly_upload');
    assert.equal(cfg.folder, 'streamwilly');
  });

  await t.test('builds valid Cloudinary unsigned upload endpoints for video and image', () => {
    assert.equal(
      buildCloudinaryUploadUrl('ghidrabp', 'video'),
      'https://api.cloudinary.com/v1_1/ghidrabp/video/upload'
    );
    assert.equal(
      buildCloudinaryUploadUrl('ghidrabp', 'image'),
      'https://api.cloudinary.com/v1_1/ghidrabp/image/upload'
    );
    assert.throws(() => buildCloudinaryUploadUrl('../bad', 'video'));
  });

  await t.test('validates res.cloudinary.com https URLs strictly', () => {
    assert.equal(
      isValidCloudinarySecureUrl(
        'https://res.cloudinary.com/ghidrabp/video/upload/v1/streamwilly/movie.mp4',
        'ghidrabp'
      ),
      true
    );
    assert.equal(
      isValidCloudinarySecureUrl(
        'https://res.cloudinary.com/ghidrabp/image/upload/v1/streamwilly/poster.jpg',
        'ghidrabp'
      ),
      true
    );
    assert.equal(
      isValidCloudinarySecureUrl(
        'http://res.cloudinary.com/ghidrabp/video/upload/v1/movie.mp4',
        'ghidrabp'
      ),
      false
    );
    assert.equal(
      isValidCloudinarySecureUrl('https://evil.example.com/movie.mp4', 'ghidrabp'),
      false
    );
    assert.equal(
      isValidCloudinarySecureUrl('javascript:alert(1)'),
      false
    );
  });

  await t.test('parses Cloudinary upload success and error payloads cleanly', () => {
    const ok = parseCloudinaryResponse(
      200,
      JSON.stringify({
        secure_url: 'https://res.cloudinary.com/ghidrabp/video/upload/v123/streamwilly/demo.mp4',
      })
    );
    assert.equal(
      ok.secureUrl,
      'https://res.cloudinary.com/ghidrabp/video/upload/v123/streamwilly/demo.mp4'
    );

    assert.throws(
      () =>
        parseCloudinaryResponse(
          400,
          JSON.stringify({ error: { message: 'Upload preset not found' } })
        ),
      /Upload preset not found/
    );

    assert.throws(
      () => parseCloudinaryResponse(200, JSON.stringify({ secure_url: '' })),
      /did not return a valid secure_url/
    );
  });
});
