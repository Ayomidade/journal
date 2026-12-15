# Journal API

Run from `backend/` with Node 22 or 24. Install with `npm ci` and copy `.env.example` to the gitignored `.env`. Set `MONGODB_URI` and generate a 32-byte random JWT secret encoded as 64 hex characters. Set the bind host and trusted proxy addresses for your HTTPS deployment.

Provision the only account with `npm run create-user -- --email <email>` and enter the password at the hidden prompt. Run `npm start` and check `GET /api/v1/health`.

## Private media

Create a Standard R2 bucket and keep public access disabled. Issue a bucket-scoped Object Read & Write S3 API token. Fill in the four R2 values in `.env`. A MongoDB replica set or sharded deployment is required for media transactions. Android uses native HTTPS requests, so the bucket can leave CORS disabled. [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

Schedule `npm run cleanup-media` hourly and `npm run cleanup-media -- --reconcile` weekly from this directory with the same settings as the API. Schedule these through one operator-managed job runner. Check its nonzero exits and monitor account-wide Cloudflare R2 metrics at 70% and 90% of the Standard free-tier allocation. Keep the development bucket separate from the production bucket. [R2 pricing](https://developers.cloudflare.com/r2/pricing/)

Run `npm test` for local checks. Set `TEST_MONGODB_URI` to a replica set that permits creating and dropping a randomly named scratch database to exercise database-backed routes and cleanup. Media integration tests use an in-memory object store, synthetic AAC metadata fixtures, and the real AWS v3 presigner. Live verification additionally needs an isolated R2 bucket and the Android transport. On that setup, verify that anonymous GET is denied, the exact native PUT headers succeed, changed headers or length fail, and repeating a successful PUT fails with R2 412. Confirm each object and check read renewal, expiry, and physical removal.
