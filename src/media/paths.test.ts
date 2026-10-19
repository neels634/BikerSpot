import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { checkPhotoFile, fitWithin, isPhotoPath, photoPath, toPhotoPaths, uploadErrorMessage } from './paths.ts'

const U = '11111111-1111-4111-8111-111111111111'
const F = '22222222-2222-4222-8222-222222222222'

describe('photo paths', () => {
  it('builds paths inside the uploader’s folder and recognises only those', () => {
    const p = photoPath(U, F)
    assert.equal(p, `${U}/${F}.jpg`)
    assert.ok(isPhotoPath(p))
    assert.ok(isPhotoPath(p, U))
    assert.ok(!isPhotoPath(p, '33333333-3333-4333-8333-333333333333'))
    assert.ok(!isPhotoPath(`${U}/../x.jpg`))
    assert.ok(!isPhotoPath(`${U}/${F}.png`))
    assert.ok(!isPhotoPath(42))
  })

  it('keeps only well-formed paths from a database row', () => {
    assert.deepEqual(toPhotoPaths([photoPath(U, F), 'evil', null]), [photoPath(U, F)])
    assert.deepEqual(toPhotoPaths(null), [])
  })
})

describe('photo sizing', () => {
  it('scales down to fit, keeping the aspect ratio, and never scales up', () => {
    assert.deepEqual(fitWithin(4000, 3000, 1600), { w: 1600, h: 1200 })
    assert.deepEqual(fitWithin(3000, 4000, 1600), { w: 1200, h: 1600 })
    assert.deepEqual(fitWithin(800, 600, 1600), { w: 800, h: 600 })
    assert.deepEqual(fitWithin(0, 600, 1600), { w: 0, h: 0 })
  })

  it('rejects non-photos, animated/vector images, huge and empty files', () => {
    assert.equal(checkPhotoFile({ type: 'image/jpeg', size: 2_000_000 }), null)
    assert.equal(checkPhotoFile({ type: 'image/heic', size: 2_000_000 }), null)
    assert.match(checkPhotoFile({ type: 'application/pdf', size: 10 })!, /isn’t a photo/)
    assert.match(checkPhotoFile({ type: 'image/gif', size: 10 })!, /JPEG/)
    assert.match(checkPhotoFile({ type: 'image/png', size: 30 * 1024 * 1024 })!, /25 MB/)
    assert.match(checkPhotoFile({ type: 'image/png', size: 0 })!, /empty/)
  })
})

describe('upload error messages', () => {
  const fb = 'fallback'
  it('names the reason Storage gives instead of blaming the connection', () => {
    assert.match(uploadErrorMessage('Bucket not found', fb), /storage isn’t set up/)
    assert.match(uploadErrorMessage('mime type image/jpeg is not supported', fb), /format/)
    assert.match(uploadErrorMessage('The object exceeded the maximum allowed size', fb), /too large/)
    assert.match(uploadErrorMessage('"exp" claim timestamp check failed', fb), /Sign in again/)
  })
  it('says when Storage permissions refused the upload', () => {
    assert.match(uploadErrorMessage('new row violates row-level security policy', fb), /photo storage permissions/)
  })
  it('leaves anything else to the fallback', () => {
    assert.equal(uploadErrorMessage('', fb), fb)
  })
})
