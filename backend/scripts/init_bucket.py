"""Create the S3 bucket used for donation photos if it does not exist (idempotent)."""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.config import settings  # noqa: E402
from app.storage import S3Storage  # noqa: E402

if settings.storage_backend != "s3":
    print("STORAGE_BACKEND is not s3; nothing to do.")
    sys.exit(0)

client = S3Storage().client
for attempt in range(30):
    try:
        existing = {b["Name"] for b in client.list_buckets().get("Buckets", [])}
        if settings.s3_bucket not in existing:
            client.create_bucket(Bucket=settings.s3_bucket)
            print(f"Created bucket {settings.s3_bucket}")
        else:
            print(f"Bucket {settings.s3_bucket} exists")
        sys.exit(0)
    except Exception as exc:  # noqa: BLE001 - storage may still be starting
        print(f"Waiting for object storage ({exc.__class__.__name__})...")
        time.sleep(2)
sys.exit("Object storage did not become ready.")
