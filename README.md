# Spandan AI

Spandan AI is a local web application for agricultural pump monitoring and repair. A device owner can activate multiple monitors, review pump alerts and request service. The company portal receives the request, creates an itemized estimate and assigns a technician after the owner approves the current version.

## Run locally

Use Node.js 22.18 or newer and npm. From this directory, run:

```sh
npm ci
npm start
```

Open <http://127.0.0.1:3000>. The first start creates `data/spandan.sqlite` and installs the fictional demo records. Use `npm run dev` for file watching, or `npm run seed` to install any initial demo records on a fresh database. Re-running the seed keeps existing accounts and workflow changes.

See [DEMO_ACCESS.md](DEMO_ACCESS.md) for all logins, one-time activation codes and a walkthrough. Use separate browser profiles or an incognito window to keep the owner and company signed in simultaneously. To select a different port or database file, copy `.env.example` to `.env` and edit the relevant value.

## Application structure

- `public/` contains the responsive landing page, authentication screens, owner portal and company portal. The homepage serves the cinematic hero and interactive sample readings. The original /showcase page’s desktop scroll animation uses 144 frames extracted from the supplied 1280×720 web video, with nearby frames loaded as needed. Smaller screens and reduced-motion visitors get the supplied poster and a play control for the original web cut. The day and night illustrations from `files2.zip` appear in the landing page and blurred login design.
- `src/server.ts` serves application routes, handles authentication and assembles role-scoped data. Browser sessions poll for updates about once a second while the tab is visible. SQLite keeps accounts, scoped ownership, telemetry, quotes, visits, notifications and audit records across refreshes and restarts.
- `src/domain.ts` owns service state transitions, itemized INR calculations in paise, quotation revisions and approval rules. Approval records the exact version and amount. A technician can be scheduled only after approval. Extra charges above the accepted amount require an explicitly approved additional estimate.
- `src/telemetry.ts` validates events and deduplicates each device and event ID. Live, replay and simulation sources are labelled in the portal. Each sustained incident is recorded once. Observed time is kept separately from server-received time, and a delayed event cannot change a newer device state. The test scenario emits one sample per second and creates a critical alert at the third consecutive sample at or above 0.75.
- `src/schema.sql` initializes the database and indexes on startup. Back up the database file using SQLite’s backup facilities before moving it while the server is running. A simulation interrupted by a restart can be resumed or reset.
- The map uses bundled Leaflet and OpenStreetMap raster tiles. An internet connection is required to display the basemap. The installation markers and list stay available if the tile service fails. To switch to a different single-host HTTPS raster provider, set `MAP_TILE_URL` with `{z}`, `{x}` and `{y}`, plus `MAP_TILE_ATTRIBUTION` and `MAP_TILE_ATTRIBUTION_URL` as required by that provider. [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)

## Connect a device

The website consumes results from pump-side inference. The demo uses simulated readings and an explicitly labelled replay. No firmware or live microphone testing is part of this workspace.

To provision a real monitor on your own instance, provision it with a unique stable code and serial number:

```sh
npm run provision -- device SP-2001 BOARD-0001
```

The command prints an activation code for the owner and a separate ingest key for the firmware. Give the owner the activation code and store the ingest key on the device. Use `npm run provision -- key SP-2001` to rotate a key. Set up account provisioning using the environment variables below.

After activation, the firmware sends JSON to `POST /api/device-events` with `Authorization: Bearer <device ingest key>` and `Content-Type: application/json`. Use HTTPS on your own remote instance.

```json
{
  "deviceId": "SP-2001",
  "eventId": "SP-2001-00042",
  "observedAt": "2026-11-28T10:00:00Z",
  "source": "live",
  "type": "unusual_sound",
  "audioQuality": "usable",
  "modelVersion": "audio-v1",
  "score": 0.88,
  "durationSeconds": 30
}
```

That payload is synthetic. Generate a timezone-qualified timestamp on the device, retain the same `eventId` on retry, and send `batteryVolts` only when available. A repeated event returns `duplicate: true`. Event types include `health`, `listening`, `pump_sound`, `unusual_sound`, `audio_unclear`, `audio_unavailable` and `reading`. Only a usable unusual-sound event creates a live critical incident. Raw audio is outside this API. Explicitly simulated browser replays use the same event endpoint.

## Hosting and verification

This handoff runs locally. For a separate instance, use its own persistent `DATABASE_PATH`. Set `DEMO_MODE=false`, configure HTTPS and set `SECURE_COOKIES=true`. Provision a company administrator with `npm run provision -- admin` using `SPANDAN_ADMIN_EMAIL`, `SPANDAN_ADMIN_PASSWORD` and optional `SPANDAN_ADMIN_NAME` in the environment. Device owners register with individually provisioned activation codes. The local password reset screen displays its reset link in demo mode. SMS and push need their own configured providers.

### Brevo SMTP email alerts

Set `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER` to the Brevo SMTP login, `SMTP_KEY` to a Brevo SMTP key (not an API key), and `SMTP_FROM` to a sender verified in Brevo. Put these in the server's private `.env`; never expose the SMTP key to browser code. Set `SMTP_TO` to route all alert and service emails to one mailbox; otherwise each customer's registered email is used. Set `SMTP_ENABLED=true` to activate queued delivery, then restart the server. Run `npm run email:test -- recipient@example.com` to submit a test message, then verify the recipient inbox and Brevo transactional logs. The test command reports SMTP acceptance, which is distinct from inbox delivery.

In live mode, a new critical device incident queues one email to `SMTP_TO` when set, or to the device owner's registered address otherwise. Company service updates follow the same rule. The company can view alert email submission status in the alert detail. Demo and replay incidents do not send email. Queued mail waits for SMTP configuration or activation. Submission errors remain `unconfirmed` for review rather than retrying automatically and risking duplicate mail.

Company staff can open **Requests → a service request → Send email update** to write a service suggestion. This queues an email to the configured recipient without requiring the customer's WhatsApp opt-in. The request page shows the latest email submission status. In **Settings → SMTP email alerts**, a private company administrator can use **Send test email** to submit a test to `SMTP_TO`. SMTP submission is not proof of inbox delivery; check the destination mailbox or Brevo delivery log. The WhatsApp update button only queues a WhatsApp message.

### WhatsApp repair alerts

Sign in as a provisioned company administrator with `DEMO_MODE=false`. Open **Profile → WhatsApp repair alerts** and choose **Connect WhatsApp**. On the company phone, open **WhatsApp → Linked devices → Link a device** and scan the QR code. The connection uses [Baileys](https://github.com/WhiskeySockets/Baileys). Run one application process per instance and protect the database and its backups, which hold the linked-device credentials. The company account must be able to reach WhatsApp over the internet.

Owners can enable **WhatsApp repair alerts** in **Settings** using a number with its country code. A new live critical incident queues one message per incident in the owner's preferred language. The customer can reply to the company on WhatsApp to arrange an inspection or repair. Set `WHATSAPP_PORTAL_URL` to your public HTTPS portal origin to include a link to the incident and its **Request inspection** action. Company staff can see the submission status in the alert detail. Queued messages wait for the connection and are cancelled when the incident ends, an inspection is requested, the owner opts out, or the number changes. Demo and replay alerts stay in the portal.

```sh
npm run check
npm test
```

The integration suite uses an isolated temporary database. It verifies concurrent activation, owner isolation, private photos, exact quote totals, version checks, approval-gated scheduling, completion and extra costs, persistence across restart, simulator pause and reset, event authentication and deduplication, and password-reset token expiry by consumption.

## Next-phase options

1. Complete the Gujarati interface and localized alert templates.
2. Add warranty reminders and purchase invoice attachments.
3. Add service timeline export and a downloadable quote file.
4. Add a technician mobile view, route links and arrival updates.
5. Add scheduled inspection reminders and recurring service records.
6. Use owner notes and confirmed technician diagnosis for future audio labelling.
7. Add browser push or SMS with delivery status.
8. Add QR-based device activation.
9. Add consent-based before-and-after audio upload with file limits.
10. Add cooperative team access and multi-site summaries.
