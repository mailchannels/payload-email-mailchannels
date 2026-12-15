# MailChannels Payload Email Playground

A server-to-server email API using Payload's MailChannels email adapter. It exposes a single
authenticated endpoint and has no admin UI or browser send form. The email action is registered as a
Payload custom endpoint and served through Payload's REST API.

## Setup

1. Copy `.env.example` to `.env`.
2. Set `PAYLOAD_SECRET`, `EMAIL_ENDPOINT_TOKEN`, `MAILCHANNELS_API_KEY`, in `.env`. Use a long,
   randomly generated endpoint token. The adapter uses the default async send mode.
3. Start the app with `pnpm dev`, or run `pnpm run playground:dev` from the repository root.

Send an email by making a server-to-server request:

```js
const response = await fetch('http://localhost:3000/api/test-email', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer <EMAIL_ENDPOINT_TOKEN>`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    to: 'recipient@example.net',
    subject: 'Hello',
    text: 'Test message'
  })
})
```

Requests are rejected if authentication or MailChannels configuration is missing.

Payload uses an in-memory SQLite database only to initialize the email adapter.
