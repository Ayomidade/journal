# Personal journal app plan

The repository currently contains only a README. The backend conventions below are the initial contracts for a fresh Express ESM project. The MVP serves one privately provisioned account across Android devices. Entry dates are fixed calendar dates. The app supports offline reading from memory during the current unlocked session. iOS and persistent offline editing are later work.

## 1. Folder structure

These are the MVP source and configuration files. Keep local secrets, build output, dependency directories, and device media out of Git. Keep one npm lockfile per app. The tree uses `--` for the purpose on each line.

```text
backend/                             -- Express JSON API and administrative commands
  .env.example                       -- Environment names with placeholder values
  .gitignore                         -- Local secrets, dependencies, and runtime files
  package.json                       -- ESM, npm scripts, and backend dependencies
  package-lock.json                  -- Reproducible backend installs
  src/                               -- Backend runtime and administrative source
    app.js                           -- Express middleware, API mounting, and final error handler
    server.js                        -- Configuration, Mongo startup, and HTTP lifecycle
    config/                          -- Runtime infrastructure configuration
      env.js                         -- Validate settings and expose typed values
      db.js                          -- Connect to MongoDB and prepare required indexes
      r2.js                          -- Build the bucket-scoped S3 client
    controllers/                     -- HTTP adapters for routes and services
      healthController.js            -- API readiness response
      authController.js              -- Login, refresh, logout, and current user
      entryController.js             -- Entry actions, query serialization, and calendar
      mediaController.js             -- Upload reservation, confirmation, read links, and deletion
    middleware/                      -- Shared HTTP request and error processing
      auth.js                        -- Verify bearer JWT and active owner session
      validation.js                  -- Parse and validate request input
      rateLimit.js                   -- Limit sensitive endpoints and expensive operations
      errorHandler.js                -- Map errors to the shared error envelope
    models/                          -- Mongoose schemas and indexes
      User.js                        -- Singleton owner and media byte accounting
      Session.js                     -- Per-device refresh sessions
      Entry.js                       -- Journal content, revision, and attachment counts
      Attachment.js                  -- Object metadata, upload reservations, and cleanup state
    routes/                          -- Versioned Express routers
      index.js                       -- Mount health, auth, entries, and calendar
      authRoutes.js                  -- Public credential exchanges and authenticated profile
      entryRoutes.js                 -- Entry collection, records, and nested attachments
      mediaRoutes.js                 -- Nested attachment routes with inherited entry ID
      calendarRoutes.js              -- Month lookup
    services/                        -- Operations independent of Express
      authService.js                 -- Verify password, rotate sessions, and revoke credentials
      entryService.js                -- Retried creates, detail assembly, calendar, and entry deletion
      mediaService.js                -- Media verification, reservations, signed reads, and cleanup
      mediaInspector.js              -- Bounded image and audio inspection worker entry
    utils/                           -- Narrow, replaceable shared contracts
      response.js                    -- Shared success and error envelopes
      AppError.js                    -- Operational request errors
      catchAsync.js                  -- Forward failed async handlers to Express
      handlerFactory.js              -- Reusable, scoped Mongoose CRUD handlers
      jwt.js                         -- Issue and verify access JWTs
      password.js                    -- Hash and verify the account password
      presign.js                     -- Generate private R2 URLs with exact request constraints
      validators.js                  -- Strict input schemas and scalar parsers
    scripts/                         -- Server-side maintenance commands
      create-user.js                 -- Provision the one allowed account
      cleanup-media.js               -- Run due cleanup and periodic bucket reconciliation

mobile/                              -- Android-first Expo app
  .env.example                       -- Public API base URL only
  .gitignore                         -- Local configuration and generated files
  package.json                       -- Expo entry point, npm scripts, and dependencies
  package-lock.json                  -- Reproducible mobile installs
  app.json                           -- Expo Router, build settings, and Android permissions
  babel.config.js                    -- Expo and NativeWind transforms
  metro.config.js                    -- NativeWind stylesheet integration
  tailwind.config.js                 -- Journal tokens, breakpoints, and class scanning paths
  global.css                         -- Tailwind stylesheet entry
  nativewind-env.d.ts                -- NativeWind JSX types
  tsconfig.json                      -- Expo TypeScript settings
  app/                               -- Expo Router screens and layout groups
    _layout.tsx                      -- Root providers, privacy gate, and navigation guards
    index.tsx                        -- Startup and redirect boundary
    (auth)/                          -- Signed-out routes
      login.tsx                      -- Account login and PIN recovery entry point
    (gate)/                          -- Device unlock and setup routes
      pin-setup.tsx                  -- Create and confirm a device PIN
      unlock.tsx                     -- PIN or eligible biometric unlock
    (journal)/                       -- Routes available during an unlocked session
      _layout.tsx                    -- Journal stack above the tab frame
      (tabs)/                        -- Main navigation destinations
        _layout.tsx                  -- Responsive tab frame and safe areas
        timeline.tsx                 -- Entry feed
        calendar.tsx                 -- Month grid and selected-day list
        search.tsx                   -- Search field, filters, and results
        settings.tsx                 -- Account, theme, and privacy settings
      entries/                       -- Entry detail and editing screens
        new.tsx                      -- New entry form
        [id]/                        -- Existing entry routes
          index.tsx                  -- Entry detail and media playback
          edit.tsx                   -- Edit entry and manage attachments
      change-pin.tsx                 -- Verify the current PIN and set a new PIN
    +not-found.tsx                   -- Recovery for unknown links
  src/                               -- Mobile logic outside the route tree
    api/                             -- Network boundary and wire types
      client.ts                      -- Envelope parsing, timeouts, and authenticated fetch
      auth.ts                        -- Session endpoint calls
      entries.ts                     -- Entry list, detail, mutations, and calendar API
      media.ts                       -- Reservation, binary PUT, confirmation, and read requests
      types.ts                       -- Request, response, and filter types
    state/                           -- App-wide lifecycle through React providers
      AuthProvider.tsx               -- Secure hydration, login, refresh, and logout
      LockProvider.tsx               -- PIN, biometrics, privacy screen, and background lock
      QueryProvider.tsx              -- Query client lifecycle, focus, and network state
      ThemeProvider.tsx              -- System, light, and dark preference
    features/                        -- Composed journal interactions
      entries/                       -- Feed, detail, and editor data and views
        queries.ts                   -- Entry queries and mutation invalidation
        EntryForm.tsx                -- Shared form for create and edit
      media/                         -- Photo and voice preparation, transfer, and display
        useAttachments.ts            -- In-memory queue and attachment mutations
        preparePhoto.ts              -- Pick and compress a JPEG
        useRecorder.ts               -- Record bounded AAC audio and release on lock
        AttachmentTile.tsx           -- Playback, preview, progress, and actions
      calendar/                      -- Month data and calendar date selection
        queries.ts                   -- Month query and selected-day list inputs
        CalendarGrid.tsx             -- Responsive day grid and entry indicators
      search/                        -- Search controls and normalized query inputs
        SearchFilters.tsx            -- Tag, mood, and date controls
    components/                      -- Shared layout, input, and feedback primitives
      Screen.tsx                     -- Safe-area, keyboard, and width-aware screen frame
      Button.tsx                     -- Accessible actions and busy states
      FormField.tsx                  -- Labeled text input and validation feedback
      EmptyState.tsx                 -- Empty or unavailable state with recovery action
      ErrorState.tsx                 -- Error and retry action
      LoadingState.tsx               -- Initial loading or inline progress
      EntryCard.tsx                  -- Accessible entry summary
      MoodPicker.tsx                 -- Readable 1 to 5 scale
      TagInput.tsx                   -- Tag chips and entry field
      DateField.tsx                  -- Validated calendar date input
      PinPad.tsx                     -- PIN entry, completion, and disabled state
      ConfirmDialog.tsx              -- Confirmation for destructive actions
    lib/                             -- Small platform and domain helpers
      dates.ts                       -- Calendar parsing, bounds, and local today
      secureStorage.ts               -- SecureStore access and sensitive data cleanup
      pin.ts                         -- PIN derivation and failed-attempt policy
      queryKeys.ts                   -- Normalized TanStack Query keys
      theme.ts                       -- Tokens needed by native controls and navigation
```

Use maintained Node LTS, Express, Mongoose, `jsonwebtoken`, a small rate limiter, and the two AWS SDK v3 packages `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`. Use built-in Node crypto, environment file support, watch mode, and test runner. Use one small image parser and one audio container parser for confirmation. On mobile use Expo Router, stable NativeWind with its required peers and Tailwind, TanStack Query, and focused Expo modules for images, audio, files, network, crypto, secure storage, local authentication, and screen capture. Use `@noble/hashes` for PIN derivation. Use the stock Android font and native controls. Choose a mutually supported Expo and NativeWind version before installing and omit optional tooling. A physical Android device and a development build cover native checks. Use a compatible remote build service if local Android build tooling exceeds the phone's storage. [NativeWind installation](https://www.nativewind.dev/docs/getting-started/installation)

## 2. Backend contracts

The response module alone calls `res.status(...).json(...)`. Controllers and factory handlers call `sendSuccess`. Controllers, route handlers, middleware, and services raise or forward errors. The terminal `errorHandler` alone calls `sendError`. Register a final unmatched-route forwarder before the error handler. JSON parsing, request-size, and rate-limit errors use the same envelope. Every Express JSON response includes all five keys.

| Helper | Signature | Contract |
| --- | --- | --- |
| `utils/response.js` | `sendSuccess(res, { statusCode = 200, message, data = null, meta = null }) -> Response` | HTTP 2xx and JSON `{ success: true, message, data, meta, errors: [] }`. Require a nonempty message. Use 200 for JSON deletion responses and 201 for new resources. |
| `utils/response.js` | `sendError(res, { statusCode, message, errors = [] }) -> Response` | HTTP 4xx or 5xx and JSON `{ success: false, message, data: null, meta: null, errors }`. Each error is `{ code: string, field: string or null, message: string }`. Never echo rejected input. |
| `utils/AppError.js` | `new AppError(message, statusCode, { code, errors } = {})` | Extends Error. Exposes `message`, `statusCode`, `status` (`fail` for 4xx, `error` for 5xx), and `isOperational: true`. Optional `code` and `errors` let the middleware populate the error array. |
| `utils/catchAsync.js` | `catchAsync(handler) -> (req, res, next) => void` | Wraps the handler and forwards synchronous throws and rejected promises once via `next(error)`. The wrapped handler's success path sends a response or yields to the next middleware. |
| `middleware/errorHandler.js` | `errorHandler(error, req, res, next) -> Response or void` | Uses sendError. Forwards to Express if headers were already sent. Logs unexpected failures with a request ID and redacted context. |
| `middleware/auth.js` | `requireAuth(req, res, next) -> void` | Validates one Bearer access token, checks the active session by token claims, and sets `req.auth = { userId, sessionId }`. Auth failure flows through errorHandler. |
| `utils/jwt.js` | `signAccessToken({ userId, sessionId }) -> { token, expiresAt }`; `verifyAccessToken(token) -> { userId, sessionId, expiresAt }` | HS256 with a high-entropy server secret. Require algorithm, issuer, audience, subject, session ID, and expiry. Verification throws on failure. |
| `utils/password.js` | `hashPassword(password) -> Promise<string>`; `verifyPassword(password, storedHash) -> Promise<boolean>` | Node scrypt with versioned parameters and a random salt, fixed-time comparison, and server-only storage. |
| `middleware/validation.js` | `validate({ params?, query?, body? }) -> RequestHandler` | Runs pure validators on the corresponding sources and stores sanitized input in `req.input = { params, query, body }`. Never overwrites Express getters or passes through unknown MongoDB operators. |
| `utils/validators.js` | `parseObjectId(value, field) -> string`; `parseEntryDate(value, field) -> string`; `parseMonth(value, field) -> string`; `parseEntryListQuery(input) -> EntryListQuery`; `parseEntryCreate(input) -> EntryCreate`; `parseEntryPatch(input) -> EntryPatch`; `parseUploadRequest(input) -> UploadRequest`; `parseLogin(input) -> LoginInput`; `parseRefresh(input) -> RefreshInput` | Return validated scalars and objects or throw AppError with field-level errors. Check real Gregorian dates, types, bounds, allowed properties, duplicate query params, and normalized tags. Use the refresh parser for logout. |
| `config/r2.js` | `createR2Client(r2Config) -> S3Client` | Builds one server-only client using region `auto`, the configured HTTPS account endpoint, and bucket-scoped credentials. |
| `utils/presign.js` | `presignPut({ key, mimeType, sizeBytes, expiresAt }) -> Promise<PutLink>`; `presignGet({ key, expiresInSeconds = 300 }) -> Promise<ReadLink>` | SDK v3 signs the exact operation and key in the configured bucket. PutLink contains URL, method, exact headers, and expiry. ReadLink contains URL and expiry. Services call these helpers after ownership and state checks. |

Error mapping uses status 400 for malformed JSON, invalid IDs and dates, query errors, and Mongoose cast errors. Use 401 for missing, invalid, or expired JWTs and invalid login or sessions, with `TOKEN_EXPIRED` identifying a verified expiry. Use 404 for unmatched routes and missing owner-scoped records, 409 for duplicate keys or state conflicts, 413 for request body or declared media size, 415 for unsupported media type, 422 for Mongoose validation or failed media inspection, 429 for rate limits, 503 for temporary dependencies or an exhausted upload budget, and 500 for unexpected defects. Return a safe code on errors even when there is no field, and use `Retry-After` when a retry window is known. Apply the same rules to async middleware.

### handlerFactory.js

All exports return Express handlers wrapped by `catchAsync`. Handlers use `sendSuccess` for successful responses and forward errors to `errorHandler`. The factory takes a Mongoose model and an options object, with a small contract independent of route names. Pass `scopeToUser: true` for all journal records. The default owner field is `userId`. Scoped handlers require `req.auth.userId`, inject it on create, and include it in every lookup, update, delete, and count. Scope and route IDs remain controlled by the server. Write handlers receive an explicit field allowlist and read handlers use an explicit projection or serializer.

| Export | Signature | Behavior |
| --- | --- | --- |
| `createOne` | `createOne(Model, { scopeToUser = false, ownerField = 'userId', fields, serialize }) -> RequestHandler` | Create from allowed validated fields, set server-owned fields through the model or trusted defaults, and return 201 with the serialized resource. |
| `getAll` | `getAll(Model, { scopeToUser = false, ownerField = 'userId', filter, sort, paginate, serialize }) -> RequestHandler` | Convert validated query input through server-supplied `filter(query)` and `sort(query)` callbacks. Interpret `paginate = { defaultLimit: 20, maxLimit: 50 }` unless overridden. Return an array and list meta from the same scoped filter. |
| `getOne` | `getOne(Model, { scopeToUser = false, ownerField = 'userId', serialize }) -> RequestHandler` | Read by validated `params.id`. Return 200 or forward a 404. |
| `updateOne` | `updateOne(Model, { scopeToUser = false, ownerField = 'userId', fields, revisionField, serialize }) -> RequestHandler` | Apply an allowlisted partial update with Mongoose validators enabled. If `revisionField` is set, compare validated `body.revision` and increment atomically. Distinguish stale revision (409) from missing record (404). Return the updated serialized resource. |
| `deleteOne` | `deleteOne(Model, { scopeToUser = false, ownerField = 'userId' }) -> RequestHandler` | Hard-delete one simple scoped record and return 200 with `{ id, removed: true }`. Forward 404 when absent. Use only for resources without dependent work. |

`serialize(doc) -> object` is a server-supplied callback. Standard read shapes and write allowlists belong to the entry controller. Use `getAll` for the entry list with search filters and `updateOne` for entry text edits. Entry create uses a custom controller for request deduplication, detail uses a custom controller to assemble signed links, and delete uses a custom controller to queue object cleanup. Routes and services depend on the contracts above so a later utility replacement can be made at the HTTP boundary.

## 3. Data models and indexes

Use Mongoose timestamps where listed. Render ObjectIds as strings and MongoDB dates as ISO 8601 UTC strings. Model and request validators enforce bounds. Ensure unique indexes are ready before serving HTTP or running the setup command.

### User

| Field | Type | Rules |
| --- | --- | --- |
| `_id` | ObjectId | Owner identifier. |
| `singletonKey` | String | Required, immutable, fixed to `owner`. |
| `email` | String | Required, trimmed and lowercase. |
| `passwordHash` | String | Required, excluded from ordinary selection and all public views. |
| `mediaBytes` | Number | Nonnegative integer. Count active, pending, and awaiting-delete bytes until cleanup completes. Initial 0. |
| `createdAt`, `updatedAt` | Date | UTC Mongoose timestamps. |

Unique indexes on `singletonKey` and `email`. On the server, run `npm run create-user -- --email <email>` from `backend/`. The command obtains the password through a protected prompt or secret input, validates it, hashes it, and attempts a single insert. The unique singleton index makes a second or concurrent setup attempt fail. The setup command is the sole account creation entry point.

### Session

| Field | Type | Rules |
| --- | --- | --- |
| `_id`, `userId` | ObjectId | Session ID and required owner reference. |
| `refreshHash` | String | SHA-256 of a random 256-bit verifier. Excluded from normal selection. |
| `expiresAt` | Date | Absolute UTC expiry, 30 days after login. Enforced at request time. |
| `createdAt`, `updatedAt` | Date | UTC timestamps. |

Index `userId` and add a TTL index on `expiresAt` with expiry offset 0. Logout deletes the session row. The refresh credential contains the session ID and opaque verifier. Rotation compares and replaces the current hash atomically. Use separate sessions per installation.

### Entry

| Field | Type | Rules |
| --- | --- | --- |
| `_id`, `userId` | ObjectId | Entry ID and immutable owner reference. |
| `clientRequestId`, `createFingerprint` | String | Required, immutable UUID and digest of the original normalized create payload. Internal retry fields. |
| `title` | String | Trimmed, required, 1 to 120 characters. |
| `body` | String | Required string, up to 30,000 characters, preserves line breaks. Defaults empty for photo- or voice-led entries. |
| `mood` | Number | Required integer, 1 to 5. |
| `tags` | String[] | Default empty, up to 10 unique tags of 1 to 32 characters. Trim, lowercase, and collapse whitespace. |
| `entryDate` | String | Required Gregorian date in `YYYY-MM-DD`. Stored without offset or time. |
| `revision` | Number | Starts at 1. Increments on content edits for optimistic concurrency. |
| `attachmentCount`, `mediaSlotsUsed` | Number | Confirmed attachment count and total reserved plus confirmed slots. Initially 0, with a maximum of 6. Media transactions maintain both. |
| `createdAt`, `updatedAt` | Date | UTC timestamps. Update `updatedAt` on text edits and on visible attachment changes. |

Use unique `(userId, clientRequestId)`, descending timeline `(userId, entryDate, createdAt, _id)` with the owner ascending, and filter indexes on `(userId, tags, entryDate)` and `(userId, mood, entryDate)`. One compound text index uses `userId` as an equality prefix and weights `title` 3 and `body` 1. Text searches use MongoDB `$text`, with relevance then descending entry date, creation time, and ID. Text matching uses tokenized terms and phrases. Exact tag filtering uses the tag index. [MongoDB text-index restrictions](https://www.mongodb.com/docs/v8.0/core/indexes/index-types/index-text/text-index-restrictions/)

### Attachment

| Field | Type | Rules |
| --- | --- | --- |
| `_id`, `userId`, `entryId` | ObjectId | Attachment ID and immutable owner and entry references. |
| `clientUploadId` | String | Client-created UUID per upload attempt. |
| `key` | String | Immutable, server-generated R2 key. |
| `type`, `mimeType` | String | `photo` with `image/jpeg` or `voice` with `audio/mp4`. |
| `sizeBytes` | Number | Positive integer. Reserved value must match verified R2 size exactly. |
| `durationMs` | Number or null | Null for photos and unverified uploads. Confirmed voices use measured milliseconds in 1 to 120,000. |
| `state` | String | `pending`, `confirmed`, or `deleting`. |
| `putExpiresAt`, `confirmBy` | Date | Fixed upload URL expiry and later confirmation deadline. |
| `confirmedAt` | Date or null | UTC timestamp set on first successful confirmation. |
| `cleanupAfter`, `purgedAt` | Date or null | Next cleanup attempt and successful physical delete timestamp. |
| `cleanupAttempts` | Number | Backoff counter for R2 errors. |
| `createdAt`, `updatedAt` | Date | UTC timestamps. |

Use unique `key` and `(userId, entryId, clientUploadId)`, plus `(userId, entryId, state, confirmedAt)`, `(state, confirmBy)`, and `(state, cleanupAfter)`. Keep deleted records briefly for replay reconciliation. The maintenance command removes old tombstones after a successful R2 cleanup. Signed URLs are produced at request time and are never persisted in MongoDB.

Transactions on a MongoDB replica set keep attachment state, entry counts, and reserved bytes consistent. Use a hosted replica-set deployment or an existing replica-set development database. Keep R2 calls outside retriable MongoDB transactions. [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)

## 4. API

Base path is `/api/v1`. The method and path in the table follow that prefix unless marked R2. Authenticated requests use `Authorization: Bearer <accessToken>`. Require JSON on requests with JSON bodies. Protected and credential responses use `Cache-Control: no-store`. Success rows specify the envelope's `data` and any non-null `meta`. All use a short message. Failure rows use the shared error contract in section 2. R2 calls are separate HTTP requests to Cloudflare and use R2's native success and error responses.

### Response objects

| Name | Fields |
| --- | --- |
| `UserView` | `{ id, email }` |
| `SessionView` | `{ user: UserView, accessToken, accessExpiresAt, refreshToken, refreshExpiresAt }` |
| `EntrySummary` | `{ id, title, excerpt, mood, tags, entryDate, createdAt, updatedAt, attachmentCount }`. Excerpt is the first 160 characters of the body. |
| `EntryRecord` | `{ id, title, body, mood, tags, entryDate, createdAt, updatedAt, revision, attachmentCount }` |
| `EntryDetail` | EntryRecord with `attachments: AttachmentRead[]`. Empty array when there are no confirmed attachments. |
| `AttachmentView` | `{ id, type, mimeType, sizeBytes, durationMs, confirmedAt }` |
| `AttachmentRead` | AttachmentView with `read: { url, expiresAt }`. The storage key is internal. |
| `UploadReservation` | `{ attachmentId, status, confirmBy, upload }`. Status is pending or confirmed. Upload is `{ method: "PUT", url, headers, expiresAt }` while a PUT is available, otherwise null. |
| `ListMeta` | `{ page, limit, total, hasMore }`. Pages start at 1, default to 20 entries, and have a limit of 50. |

| Method and path | Auth | Request | Success |
| --- | --- | --- | --- |
| `GET /health` | None | None | 200 `{ ready: true }`. Return 503 through errorHandler if the database is unavailable. |
| `POST /auth/login` | Account password | `{ email, password }` | 200 SessionView and a new device session. |
| `POST /auth/refresh` | Current opaque refresh token | `{ refreshToken }` | 200 SessionView with rotated refresh and new access token. |
| `POST /auth/logout` | Refresh credential for revocation | `{ refreshToken }` | 200 `null`. Revoke the matching session if present, with the same response on an already revoked or unmatched well-formed credential. |
| `GET /auth/me` | Bearer | None | 200 UserView. |
| `GET /entries` | Bearer | Optional `q`, `tag`, `mood`, `from`, `to`, `sort`, `page`, and `limit` | 200 EntrySummary array with ListMeta. Use `q` up to 120 characters and combine supplied filters with AND. Date bounds are inclusive. Sort accepts `newest`, `oldest`, or `relevance` (requires `q`). Default is `relevance` with `q` and `newest` otherwise. |
| `POST /entries` | Bearer | `{ clientRequestId, title, body?, mood, tags?, entryDate }` | 201 EntryRecord. Return 200 with the surviving entry for a replay with the same normalized create payload. Same ID with different payload returns 409. |
| `GET /entries/:id` | Bearer | Entry ID | 200 EntryDetail with fresh five-minute links. |
| `PATCH /entries/:id` | Bearer | `{ revision, title?, body?, mood?, tags?, entryDate? }`, with at least one content field | 200 EntryRecord. Stale content revision returns 409 `ENTRY_CONFLICT`. |
| `DELETE /entries/:id` | Bearer | Entry ID | 200 `{ id, removed: true }`. Entry disappears after MongoDB commit. Object cleanup is asynchronous. Repeated deletes have the same success shape. |
| `GET /calendar?month=YYYY-MM` | Bearer | Required calendar month | 200 `{ month, days: [{ date, count }] }`, sorted, with only dates that have entries. Use `GET /entries?from=DATE&to=DATE` to show a selected day's entries. |
| `POST /entries/:id/attachments/uploads` | Bearer | `{ clientUploadId, type, mimeType, sizeBytes }` | 201 UploadReservation for a new slot or 200 for a replay. Mismatched metadata for a reused ID returns 409. A confirmed replay returns a null upload. |
| `PUT <upload.url>` at R2 | URL signature and signed headers | Exact binary file bytes and the returned headers | R2 2xx upon upload. On 412, reconcile through confirm. |
| `POST /entries/:id/attachments/:attachmentId/confirm` | Bearer | Entry and attachment IDs, empty body | 200 AttachmentRead after verification and commit, including on a confirmed retry. Return 409 `UPLOAD_NOT_READY` if bytes are not yet visible, 409 `UPLOAD_EXPIRED` when the confirmation deadline elapsed, or 422 if bytes fail inspection. |
| `GET /entries/:id/attachments/:attachmentId/read-url` | Bearer | Entry and confirmed attachment IDs | 200 `{ url, expiresAt }`. R2 GET receives the URL directly. |
| `GET <read.url>` at R2 | URL signature | Optional Range for playback or seeking | R2 200 with bytes, or 206 with the requested byte range. |
| `DELETE /entries/:id/attachments/:attachmentId` | Bearer | Entry and attachment IDs | 200 `{ id: attachmentId, removed: true }`. Release the entry slot and hide the attachment immediately. Retry safely under the same entry. The cleanup worker deletes the private object. |

The same entry request UUID may be replayed while its row exists. After an ambiguous create, retry the exact request only while that create is still pending in the editor. On an ambiguous edit, read the entry again before deciding whether another edit is needed. Validate both date bounds before querying. Require page and limit to be positive integers and cap them at 10,000 and 50, respectively. Use `entryDate`, `createdAt`, and `_id` as the ordered tie breakers for date sorts. Reject extra fields, arbitrary sort keys, and direct MongoDB selectors.

## 5. Media and R2

### Bucket and network

- Create a private Standard R2 bucket for production and a separate development bucket if using live integration checks. Disable the public development URL, public custom domains, and public sharing. Use a bucket-scoped read/write API token held by the backend. The app targets the S3 API hostname inside the presigned URL. [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- Leave CORS unconfigured for the native Android MVP. If browser support is later added, allow only the actual HTTPS app origin and explicit local dev origin, `PUT` and `GET`, and the actual upload headers plus `Range` when needed. Expose range response headers only when the browser uses them. Test browser preflight against the live bucket at that time. CORS limits browser behavior. R2 credential and URL signatures enforce access. [Cloudflare R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/)
- Use `journal/v1/<ownerId>/<entryId>/<attachmentId>.jpg` or `.m4a`. IDs are opaque and the backend chooses the extension. Use no titles, filenames, emails, or tag strings in keys.
- Sign PUT for 5 minutes, with exact `Content-Type`, `Content-Length`, and `If-None-Match: *`. Include `Cache-Control: private, no-store` as a signed object header. Confirm the SDK's signed-header list and the actual Android request on the wire. Have the binary file uploader provide the exact byte length, either explicitly or from its native file body. Use a fixed deadline for a reservation so retries cannot extend its write window. Fresh GET URLs last 5 minutes. [AWS SDK presigner headers](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/Package/-aws-sdk-s3-request-presigner/) [R2 conditional writes](https://developers.cloudflare.com/r2/api/s3/conditional-operations/)

### Prepare, upload, verify

1. Convert selected photos to JPEG on-device with `expo-image-manipulator`. Start with a longest edge of 1,600 px and quality 0.8. Step down size and quality with bounded attempts until the output is at most 2,000,000 bytes. Verify orientation and removal of location metadata on the actual output. Use its final bytes as the upload input. [Expo ImageManipulator](https://docs.expo.dev/versions/latest/sdk/imagemanipulator/)
2. Record mono AAC in an MPEG-4 audio container with `expo-audio`. Use a foreground timer and native duration stop where supported, plus Android's native maximum recording file size as a guard. Target a practical bitrate such as 64 kb/s. Finalize the recording and check the resulting file. Cap accepted audio at 120,000 ms and 5,000,000 bytes. Test recorder finalization just below and at the boundary. Voice playback remains foreground-only. [Expo Audio](https://docs.expo.dev/versions/latest/sdk/audio/)
3. Save the entry first. Reserve with a stable upload UUID and the measured file size. Atomically enforce six active slots per entry, where active means pending or confirmed. Enforce media type, byte cap, and available owner budget before signing. Pending reservations last 30 minutes for confirmation. Use Expo FileSystem binary PUT with native progress and cancellation. Send the file as-is and check HTTP status. The Express API accepts metadata JSON only. [Expo FileSystem](https://docs.expo.dev/versions/latest/sdk/filesystem/)
4. On confirm, verify current ownership and pending state, then `HeadObject` the assigned key for length and MIME. Read a bounded amount of bytes directly from R2 for content inspection, with an absolute byte ceiling, network timeout, and one inspection at a time per owner. A small JPEG parser checks file type, parseable dimensions, and the pixel bound. Use MP4Box.js to validate one AAC audio track, no video, consistent sample timing and file bounds, and a playable duration at most 120 seconds. Verify the recorded Android container profile with files from the target device. Run parsing off the HTTP thread with a deadline. Store measured voice duration and verified metadata. Media is never stored on the API filesystem. [MP4Box.js library](https://github.com/gpac/mp4box.js)
5. Commit confirmation with a state guard and increment the entry's confirmed count in the same transaction. Recheck entry and reservation state after R2 verification so a deletion that won the race cannot be undone. Signed conditional creation protects a verified object against overwrite. If confirmation fails permanently, schedule cleanup, free the slot, and prompt the app to replace the file. If inspection or R2 temporarily fails, keep the reservation and allow confirmation retry.
6. On read, sign links for confirmed attachments only. The timeline, calendar, and search use summaries and counts. Renew a link when the user opens or plays media and its expiry is near, or once after an expiry failure. Keep a stable per-attachment in-memory image cache key during the unlocked session. Fetch only visible photos and stream audio on demand. Each range request counts as a read.

### Delete, reconcile, and stay within the free tier

- A delete or cancellation atomically marks affected attachments as deleting and adjusts the entry state or deletes the entry. The result is visible on the next API read. The maintenance command deletes physical R2 objects by stored key. Wait until at least 10 minutes past any still-relevant PUT deadline before deleting an object that an issued PUT could recreate. Previously issued GETs can work until expiry or physical deletion, whichever happens first.
- Schedule cleanup hourly. Expire pending reservations after 30 minutes. Retry R2 delete with bounded batches and backoff. A successful delete or already-missing object allows the command to mark the record purged and release its reserved bytes once. Keep the tombstone for seven days. Reconcile the app prefix with paginated R2 listings weekly, sweeping objects older than one day with no live reservation or confirmed record, and checking deleting tombstones for late arrivals. Use primary MongoDB reads for reconciliation and never reuse object keys. Alert on old pending deletions or storage accounting drift.
- R2 Standard includes **10 GB-month storage, 1 million Class A operations, and 10 million Class B operations per month**. PUT and LIST consume Class A. HEAD, GET, and range GETs consume Class B. DeleteObject is free under the published pricing. Signing URLs consumes no R2 request. [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- Use a starting application budget of 8 GB of reserved plus stored bytes, enforced transactionally at reservation. Review Cloudflare's account-wide storage and operation totals and flag 70% and 90% of free-tier usage. Bound URL issuance and confirmation retries, and avoid polling R2 from the app. As a sizing check, four 2 MB photos and two 5 MB voices per day use roughly 540 MB of new storage in 30 days at those caps. Review storage growth before the budget is reached. The account totals also include other R2 usage and direct signed reads, so local counters track the journal allocation while Cloudflare provides billing totals.

## 6. Mobile UI

Use a quiet reading surface, generous line spacing, familiar controls, and a single obvious primary action per screen. Default to system appearance, with light and dark overrides in Settings. Use the native system font and support large font settings, TalkBack, and reduced motion. Label mood values and calendar markers in words. Use shape, text, or icons alongside colors for focus, errors, and selection.

### Design tokens

| Token | Light | Dark |
| --- | --- | --- |
| Canvas | `#F6F5F1` | `#131815` |
| Surface | `#FFFFFF` | `#1C2420` |
| Text | `#202820` | `#EDF2EC` |
| Secondary text | `#4C5D53` | `#BAC9BF` |
| Control border | `#718278` | `#788C7F` |
| Primary and focus | `#315C48` | `#A8D4B6` |
| On primary | `#FFFFFF` | `#18281F` |
| Selected surface | `#E2EFE6` | `#294136` |
| Error | `#9C2929` | `#FFB5AD` |

| Token | Values |
| --- | --- |
| Spacing | 4, 8, 12, 16, 24, 32, and 48 dp |
| Type size and line height | Caption 12/18, label 14/20, body 16/25, section 20/28, title 28/36 sp |
| Corners | Small 8 dp, control 12 dp, card or sheet 18 dp, chips and circular targets fully rounded |
| Touch and focus | At least 48 dp for primary controls, 2 dp visible focus indicator, explicit screen reader state |
| Content widths | Auth and lock forms max 420 dp, reading and single-column forms max 680 dp, multi-pane workspaces max 1,080 dp |
| Breakpoints | Base below 600 dp, `sm` from 600, `md` from 768, `lg` from 1,024. Reflow by window width, including rotated and split-screen layouts. |

Use flex layouts, wrapping rows, and `minWidth: 0` where needed. Apply safe-area insets around the system bars, including sticky actions and dialogs. Let forms scroll above the keyboard and let buttons grow for wrapped text. On phones, navigation sits at the bottom. At tablet widths, the tab frame can use a rail when the content still fits at the current font scale. When panes would compress controls, stack them. The smallest calendar layouts keep seven columns when accessible and offer a vertically listed date selector when enlarged text or the available width makes the grid impractical.

### Reusable components

Props below name the inputs and callbacks owned by each component. Feature screens own data loading and mutation state.

| Component | Props | Responsive behavior |
| --- | --- | --- |
| `Screen` | `title, children, width, scroll, keyboardAware, footer?` | Applies safe areas and centered max widths. Footer wraps and stays clear of the keyboard. |
| `Button` | `label, onPress, variant?, busy?, disabled?, accessibilityLabel?` | Full width where space is tight, intrinsic width in button groups, comfortable touch target. |
| `FormField` | `label, value, onChangeText, error?, hint?, multiline?, secure?, keyboardType?, disabled?` | Labels and field errors wrap. Long writing fields grow within a scrollable editor. |
| `LoadingState`, `EmptyState`, `ErrorState` | Loading `label, compact?`. Empty `title, description?, actionLabel?, onAction?`. Error `message, onRetry?, compact?`. | Stack copy and recovery actions in narrow panes. Live announcements for meaningful status changes. |
| `EntryCard` | `entry: EntrySummary, onOpen` | Flexible summary and wrapping tags. Accessible name includes title, date, and mood. |
| `MoodPicker` | `value, onChange, disabled?, error?` | Wraps five labeled choices or uses a vertical list at large type sizes. |
| `TagInput` | `tags, onChange, maxTags, error?, disabled?` | Wrapping removable chips and a label for each remove action. |
| `DateField` | `label, value, onChange, error?, disabled?` | Labeled date input with `YYYY-MM-DD` hint and a calendar shortcut when applicable. |
| `PinPad` | `length, onComplete, disabled?, error?, busy?` | Responsive numeric entry, accessible digit controls, and space for lockout feedback. |
| `ConfirmDialog` | `open, title, message, confirmLabel, onConfirm, onCancel, busy?, error?` | Scrollable on tight screens, centered with limited width on tablets. Uses focus restoration. |
| `EntryForm` | `initialValues, onSave, onCancel, attachments, busy?, errors?, readOnly?` | Stacked on phones. At wider sizes keep writing in a readable column and use a secondary panel for metadata and attachments. |
| `AttachmentTile` | `attachment, status, progress?, readUrl?, onOpen?, onRetry?, onRemove?, onCancel?` | Flexible photo aspect ratio and duration text. Audio controls wrap. Upload, playback, offline, and error states operate per item. |
| `CalendarGrid` | `month, counts, selectedDate, onSelectDate, onChangeMonth` | Flexible day cells and labeled counts. Switches to date list when grid targets and text cannot fit. |
| `SearchFilters` | `value, onChange, onApply, onClear, errors?` | Use a scrollable sheet on phones and an inline panel at wider sizes. |

### Screens and states

| Screen | Phone layout | Tablet adaptation | Loading, empty, and error states |
| --- | --- | --- | --- |
| Startup | Centered neutral surface until secure storage and route state resolve. | Narrow centered status area. | Show a short startup indicator. Signed-out state routes to Login. SecureStore failure shows retry. Routed journal content stays gated during hydration. |
| Login and PIN recovery | Stacked email and password form with safe-area and keyboard-aware scrolling. PIN recovery explains that the account password is required. | Centered form up to 420 dp. | Empty fields at first load, submitting indicator, invalid credentials or network error inline, offline recovery disabled with explanation. |
| PIN setup | Create and confirm a six-digit PIN with opt-in biometrics after PIN creation. | Centered narrow form. | Empty first step, saving state, mismatch and storage failure with retry, PIN-only path when biometrics are unavailable. |
| Unlock | PIN pad, optional biometric button, and recovery action. | Centered, width-limited pad with full-size controls. | Empty PIN and prompt progress, cancellation returns to PIN, countdown for throttled attempts, recovery on storage failure. |
| Timeline | Date-ordered virtualized list, new-entry action, pull to refresh. | Wide centered single-column feed with more surrounding space and rail navigation when it fits. | Skeleton first load, first-entry prompt, retry on failure, inline pagination retry, and cached rows with an offline indicator when available. |
| Entry detail | Title, mood, date, tags, body, then attachments and edit or delete actions. | Body remains in a reading-width column. Attachments may sit alongside it or use a wrapped media row. | Skeleton, deleted or missing entry with return action, retryable fetch failure, no attachment section when empty, offline text with independent media indicators. |
| New entry | Stacked title, body, mood, tags, date, and media controls. Sticky save above safe area and keyboard. | Writing column and optional metadata panel. | Blank fields with local today prefilled, field validation, save in progress, per-item upload states, permission and network errors. Preserve in-memory form when save fails. |
| Edit entry | Prepopulated form with attachment controls and discard confirmation. | Same shared layout as New entry. | Loading and missing-entry states, inline save or upload failures, conflict view with current remote version and unsaved text preserved until the user chooses what to keep. |
| Calendar | Month controls and seven-day grid, with selected date and entry list below. | Grid beside the selected-day entries when room permits. | Skeleton for month, no entries message on selected days, separate month and day retries. Cached months and day results remain readable offline. |
| Search | Search field, filters button, clear action, and result list. | Inline filter panel alongside results at larger widths. | Initial prompt, debounced loading, zero results with clear-filters action, retryable errors, cached matching requests only when offline. |
| Settings and Change PIN | Grouped account, theme, privacy, sign-out, and PIN actions. Change PIN verifies current PIN in a focused form. | Limited-width settings and centered PIN form. | Initial settings hydration, unsupported biometrics explained, storage errors with retry, validation and busy states on PIN change, sign-out confirmation. |
| Unknown link | Safe recovery with the appropriate navigation destination. | Centered message and button. | Neutral fallback for an unknown route. A private deep link must pass the lock gate before resolving protected content. |

Photo selection uses the system picker. Photo preview, recording, filter controls, and destructive confirmations use bounded sheets or dialogs with close and cancel actions. Show appropriate permission-denied and retry states and short helper text for the attachment limits before capture. Use copy and icons to distinguish recording time, upload progress, verification, and saving.

## 7. App state and data flow

- **Auth.** On login store the refresh credential and its expiry in SecureStore. Keep the access token in memory while unlocked. Hydrate only the minimal saved session metadata for navigation. Load or rotate credentials after unlock. Use one refresh request in flight per installation. Retry a protected request at most once after a successful refresh, and only when the server rejected it before running the handler. Definitive session invalidation clears owner state and returns to Login. A network failure leaves the refresh state available for recovery. If a refresh result is lost and the stored token has already rotated, require login again.
- **Lock.** Route states are starting, signed out, PIN setup required, locked, and unlocked. Bind protected screens and queries to the unlock gate. Immediately cover journal content on background and Android blur, lock on background, cancel recording and playback, cancel network work, drop signed URLs, purge the journal query cache, and prevent late callbacks from populating a new session. Recheck app state and attempt identity before accepting biometric results. The Android system picker can background the app. Keep a returned selection or an unsaved editor form in process memory behind the lock during the current app run and require unlock before showing it. Drop these on sign-out or process termination. [React Native AppState](https://reactnative.dev/docs/appstate.html) [Expo Router protected routes](https://docs.expo.dev/router/advanced/protected/)
- **Keys.** Use `['journal', userId, 'timeline', filters]`, `['journal', userId, 'entry', id]`, `['journal', userId, 'search', filters]`, `['journal', userId, 'calendar', month]`, and `['journal', userId, 'day', date]`. Canonicalize trimmed text, tags, and dates and omit unset filters. Infinite queries use page params and deduplicate by entry ID. Keep signed links separate from text data in an unlocked-memory map keyed by entry and attachment. Strip the wire URLs from the cached entry payload.
- **Caching and sync.** Use about 30 seconds stale time and 5 minutes unused-query retention during the unlocked session. Feed TanStack focus and network signals from AppState and Expo Network. Recheck active data on unlock, reconnect, or pull to refresh. Invalidate timeline, affected detail, calendar months and days, and search after successful mutations. Include the old and new month when an edit moves an entry. Use the content revision for conflicts. Display server-synced state after a mutation succeeds and keep unsaved edits available if it fails.
- **Uploads.** Process one file at a time on the phone. Save the entry before sending media, track preparing, queued, uploading, verifying, complete, cancelled, and failed states, and never roll back saved text when an attachment fails. Use byte-based transfer progress from the file task. For a timeout or 412, try confirm before uploading again. On `UPLOAD_NOT_READY`, retry the same file and URL with bounded backoff while valid. If the PUT link has expired and confirm reveals no object, cancel that reservation and use a new upload UUID. Bound repeat validation attempts. Cancellation aborts the local transfer and requests server deletion when online. Reservations clean up on the server when the app cannot cancel. Prune app-owned temporary files after save, discard, sign-out, and stale-startup cleanup.
- **Offline MVP.** Treat mutations as online actions and skip durable mutation queues. Show the last successful text query results in memory while the same unlocked session continues. A cold offline launch, or return after background lock and cache eviction, presents an offline empty or retry state after local unlock. If connectivity drops in the editor, hold current text and media work in memory, disable submission until online, and explain the state. Media is best effort from unlocked memory. Use memory-only image caching and no application-managed audio downloads. Persistent offline commits, conflict resolution, and encrypted local storage belong to a later phase. [Expo Image cache options](https://docs.expo.dev/versions/latest/sdk/image/) [Expo Audio](https://docs.expo.dev/versions/latest/sdk/audio/)

## 8. Security

- **Account and session.** Provision the owner on the server. Hash passwords with scrypt, unique random salts, and tuned parameters. Start with OWASP's scrypt `N=2^17, r=8, p=1` where hosting resources allow, configure adequate Node memory, and throttle password verification. Require a strong passphrase with a 12-character minimum and accept up to 128 characters. Serve through HTTPS, enforce conservative auth and upload limits, bind JWT to issuer and audience, and scope every data access by verified owner. Access JWTs last 15 minutes. Store only hashed refresh verifiers server-side and check session validity on every protected request. Sign-out revokes the current session when online and always clears local secrets and state. A session that could not be revoked offline expires server-side on schedule. [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- **Device PIN and biometrics.** Store a random salt, versioned PBKDF2-SHA256 verifier, and failed-attempt counters in Android-backed SecureStore. Calibrate the derivation on the target phone. The PIN stays on that installation. Use escalating delays after five failures, persist cooldown across restarts, and require a fresh account password to reset a forgotten PIN. Enable Android strong biometrics only after PIN setup and user opt-in. A biometric error or changed enrollment returns to the PIN path. Use screen capture protection to hide Android recent-app previews. Exclude SecureStore from Android backup and cover protected content during transitions. [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) [Expo LocalAuthentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/) [Expo ScreenCapture](https://docs.expo.dev/versions/latest/sdk/screen-capture/)
- **Data and keys.** HTTPS protects API and R2 traffic in transit. Require encrypted database volumes and backups from the chosen MongoDB provider before production. R2 automatically encrypts stored objects and object metadata with provider-managed keys. SecureStore encrypts the stored app credential and PIN verifier using platform facilities. The PIN itself is a local access gate. Temporary device media can exist inside the app sandbox until cleaned up. Journal content in running app memory, text available to the server and MongoDB, and media decoded on the device have no added application-layer encryption. Keep credentials, journal payloads, presigned URLs, and URL query strings out of logs, analytics, and crash reports. [Cloudflare R2 data security](https://developers.cloudflare.com/r2/reference/data-security/)
- **Private media and search.** The private bucket requires a signature or server credentials. The mobile app receives short-lived bearer URLs for a specific object and operation. Keep object keys and bucket credentials on the backend. The MVP uses server-readable journal text to support MongoDB text indexing, so infrastructure with sufficient access can read content. End-to-end encryption would move text indexing and search to trusted devices or require a different design that explicitly accounts for search leakage. Revisit key backup, device enrollment, encrypted attachments, and search behavior before undertaking that phase.

## 9. Build phases

Use the following order. File references are relative to the repository root unless a folder prefix is already shown. Use small focused Node checks and physical Android acceptance checks for high-risk flows.

### 1. Backend foundation and entry CRUD

Scope includes ESM configuration, Mongo indexes, private user provisioning, session management, Express error and response contracts, and the text CRUD API. Create the entry list with basic ordering and paging.

Files touched include `backend/package*.json`, `backend/.env.example`, `backend/.gitignore`, `backend/src/{app,server}.js`, `config/{env,db}.js`, `models/{User,Session,Entry}.js`, `controllers/{healthController,authController,entryController}.js`, `routes/{index,authRoutes,entryRoutes}.js`, `middleware/`, `services/{authService,entryService}.js`, and the utilities except `presign.js`, all under the backend tree. Add `src/scripts/create-user.js`.

- [ ] First setup succeeds once. Concurrent attempts produce one owner. No account creation route is reachable.
- [ ] Cross-device login uses distinct sessions. Refresh rotation, logout, expired access, authorization checks, and rate limits work.
- [ ] Error mapping and HTTP envelopes match for all route paths. Journal controllers use the helper contract.
- [ ] Create, list, detail, edit, and delete work with fixed dates, retry-safe active creates, and revision conflicts.

### 2. Private R2 media

Scope includes file constraints, signed binary upload and read, confirmation, private storage credentials, and the cleanup command. Use a small integration harness or an Android upload spike to validate the transport before building the UI.

Files touched include `backend/package*.json`, `backend/.env.example`, and `backend/src/config/{env,db,r2}.js`, `models/{Attachment,Entry,User}.js`, `controllers/{mediaController,entryController}.js`, `routes/{entryRoutes,mediaRoutes}.js`, `services/{mediaService,mediaInspector,entryService}.js`, `middleware/rateLimit.js`, `utils/{presign,validators}.js`, and `scripts/cleanup-media.js` under `backend/src`.

- [ ] Private bucket blocks anonymous access. Android sends the exact signed headers. Wrong type header, wrong length, and object overwrite fail.
- [ ] Every confirmed attachment has verified metadata. Malformed files, excessive duration, oversize uploads, and a seventh slot are rejected.
- [ ] Confirm retries, lost uploads, cancellation, concurrent limits, and delete races leave counts and object linkage consistent.
- [ ] Read URLs expire and can be renewed. Object and orphan cleanup complete across retries. Budget accounting releases deleted bytes once.

### 3. Mobile app shell, login, and lock

Scope includes Expo Router and NativeWind, theme and responsive primitives, HTTP client, secure auth, startup, login, PIN setup and recovery, biometrics, and settings. Keep journal routes gated on a successful local unlock.

Files touched include root configuration under `mobile/`, `mobile/app/{_layout,index,+not-found}.tsx`, `app/(auth)/`, `app/(gate)/`, `app/(journal)/{_layout,change-pin}.tsx`, the tab frame and Settings, `mobile/src/state/`, `api/{client,auth,types}.ts`, `lib/{secureStorage,pin,theme,queryKeys}.ts`, and shared shell, PIN, form, feedback, and dialog components.

- [ ] A real Android device logs in, starts locked on relaunch, and locks on background.
- [ ] PIN failures throttle, password recovery works online, biometric cancellation falls back to PIN, and biometrics respect enrollment.
- [ ] Protected content stays covered during app switcher use, permission prompts, system picker transitions, and private deep links.
- [ ] Logout and invalidation clear device secrets and cached content. Light and dark shells fit small phones and tablets.

### 4. Timeline, detail, editor, and attachments

Scope includes timeline paging, detail, create and edit, revision conflicts, photo preparation, bounded recording, direct uploads, and attachment management.

Files touched include the Timeline route and `mobile/app/(journal)/entries/`, `mobile/src/api/{entries,media,types}.ts`, `features/{entries,media}/`, `lib/{dates,queryKeys}.ts`, and entry, date, mood, and tag components.

- [ ] An entry saved on one device appears on another after refresh, with its fixed date preserved.
- [ ] Save, edit, delete, conflict review, preview, and playback work through normal screens.
- [ ] Photo compression, voice duration, size limits, progress, retry, cancellation, and partial upload failures are visible and testable.
- [ ] Offline reads work from the current unlocked session cache and show meaningful empty and retry states. Lock stops journal audio and removes cached content from view.

### 5. Calendar and search

Scope includes the month endpoint and Mongo text index, combined filters, selected-date lists, responsive calendars, and normalized search keys.

Files touched include `backend/src/models/Entry.js`, `controllers/entryController.js`, `routes/{index,calendarRoutes}.js`, `services/entryService.js`, and `utils/validators.js`. Mobile changes cover the Calendar and Search routes, `src/features/{calendar,search}/`, `src/features/entries/queries.ts`, `src/api/entries.ts`, and date and key helpers.

- [ ] Calendar counts and selected-day lists match near month boundaries, leap days, and device time-zone changes.
- [ ] Text, tag, mood, and inclusive date filtering work independently and together. Results page and sort stably.
- [ ] Moving or deleting an entry updates affected timeline, search, and calendar data across devices after refresh.
- [ ] Dates, mood, filters, and empty or offline states are usable with larger text and TalkBack.

### 6. Polish and release readiness

Scope includes accessibility, permission recovery, production secrets, Android packaging, backup and recovery checks, media cleanup scheduling, and resource use on the phone.

Files touched include `mobile/app.json`, `mobile/eas.json`, shared form and dialog components, media handling, backend HTTPS configuration, and `backend/src/scripts/reset-password.js`. The [release checklist](RELEASE.md) records the Android build, production setup, and recovery procedures.

- [ ] Verify on a compact Android phone and tablet-sized window in portrait and landscape, with large type, light and dark mode, keyboard open, and safe areas.
- [ ] Verify upload expiry while using the app, background lock during recording or transfer, process termination cleanup, corrupt inputs, and ambiguous network outcomes.
- [ ] Confirm production HTTPS and database backups, private bucket permissions, redacted logs, scheduled cleanup, and usage thresholds.
- [ ] Install a release build and complete the owner setup, login, offline reading, entry sync, and media smoke checks.

## 10. Risks and open questions

| Risk or open question | Plan |
| --- | --- |
| Which Android device and Expo SDK pair will be used first? | Select a supported stable Expo and NativeWind pair during the shell setup and prove the native upload transport on the actual phone during the media phase. |
| Can the Android uploader preserve signed length, content type, cache policy, and create-only headers? | Test raw native file PUT before committing to a transport. A compatible Expo binary uploader must pass the same live R2 checks. Keep byte and state verification on the server. |
| Will Android recordings at the timer boundary be accepted? | Test supported device encoders and sample timing. Tune the recorder stop slightly below 120 seconds if container finalization adds duration. Keep the server limit at 120 seconds. |
| Where will the API, replica-set MongoDB, and cleanup schedule run? | Choose during backend setup. Verify backup and recovery procedures, the production TLS endpoint, and how hourly and weekly tasks run when the API is idle. |
| How should the account password or lost-device sessions be recovered? | The server operator can use a controlled administrative recovery procedure that changes the existing owner password and revokes affected sessions. Decide the operating procedure before production. |
| A leaked signed URL grants time-limited access. | Keep read URLs short-lived and out of logs, stop signing as soon as media is removed, and complete physical cleanup through the durable state machine. |
| Storage and provider costs can grow over time. | Monitor storage growth and account totals. Decide what to archive before raising the application budget. |
| Concurrent edits and ambiguous network results can surprise the editor. | Check revisions, preserve the user's current text during conflict recovery, and reconcile upload retries against server state. |
| Offline editing needs durable private storage. | Treat it as a separate design covering encryption, key recovery, queue durability, and conflicts. |

Later phases may add daily reminder notifications, on-this-day memories, streaks and a weekly mood chart, prompts and templates, autosaved drafts, pinned entries, Markdown or PDF export, and hidden entries behind a second PIN. Stable entry IDs and fixed calendar dates support the date-based features. Keep reminders and drafts at the mobile feature boundary, and keep entry serialization explicit for export. Hidden entries need separate decisions about access, search visibility, and media access before design. Validate iOS permissions, auth, media transport, and lifecycle independently when iOS enters scope.
