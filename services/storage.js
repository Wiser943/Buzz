// Permanent file storage on any S3-compatible bucket (Cloudflare R2, Backblaze B2, AWS S3, Supabase...).
// Set S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL (the public address of the bucket)
// and, for R2/B2, S3_ENDPOINT. S3_REGION defaults to "auto".
const fs = require('fs');
let client = null;
const enabled = () => !!(process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY && process.env.S3_PUBLIC_URL);
function getClient() {
  if (client) return client;
  const { S3Client } = require('@aws-sdk/client-s3');
  client = new S3Client({
    region: process.env.S3_REGION || 'auto',
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: !!process.env.S3_ENDPOINT,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
  });
  return client;
}
// Uploads a file from disk, deletes the local copy and returns its public URL.
async function putFile(localPath, key, contentType) {
  const { PutObjectCommand } = require('@aws-sdk/client-s3');
  const size = (await fs.promises.stat(localPath)).size;
  await getClient().send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: fs.createReadStream(localPath), ContentLength: size, ContentType: contentType || 'application/octet-stream', CacheControl: 'public, max-age=31536000' }));
  fs.promises.unlink(localPath).catch(() => {});
  return process.env.S3_PUBLIC_URL.replace(/\/+$/, '') + '/' + key;
}
// 's3' = bucket, 'disk' = persistent disk (UPLOAD_DIR set), 'ephemeral' = lost on every redeploy
const mode = () => enabled() ? 's3' : process.env.UPLOAD_DIR ? 'disk' : 'ephemeral';
module.exports = { enabled, putFile, mode };
