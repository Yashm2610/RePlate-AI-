#!/bin/sh
# Writes the S3 identities from environment variables (never baked into the image),
# then starts SeaweedFS with its S3 gateway. Anonymous users may only read the images bucket.
set -eu
cat > /tmp/s3.json <<JSON
{"identities":[
  {"name":"replate","credentials":[{"accessKey":"${S3_ACCESS_KEY_ID}","secretKey":"${S3_SECRET_ACCESS_KEY}"}],
   "actions":["Admin","Read","Write","List","Tagging"]},
  {"name":"anonymous","actions":["Read:${S3_BUCKET}"]}
]}
JSON
exec weed server -dir=/data -s3 -s3.port=8333 -s3.config=/tmp/s3.json
