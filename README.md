# Payload Email MailChannels

<!-- oxfmt-ignore-start -->
[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![License][license-src]][license-href]
<!-- oxfmt-ignore-end -->

Payload CMS email adapter for MailChannels.

Leverages [`@mailchannels/sdk`](https://github.com/mailchannels/mailchannels-email-api-sdk-js)
package, the Official MailChannels Email API SDK for Node.js.

- [✨ Release Notes](CHANGELOG.md)
- [🏀 Online playground](https://stackblitz.com/github/mailchannels/payload-email-mailchannels?file=playground%2Fpayload.config.ts)

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Usage](#usage)
- [Errors](#errors)
- [References](#references)
- [License](#license)
- [Development](#development)

## Features

- Payload CMS 3 email adapter powered by the official MailChannels Node.js SDK.
- Queues email asynchronously by default; `sendMode: "sync"` sends immediately and supports dry
  runs.
- Maps Payload sender and recipient fields, text/HTML, headers, string or Buffer attachments,
  iCalendar events, and DKIM to the MailChannels API.
- Supports campaign IDs, click/open tracking, transactional message settings, unsubscribe domains,
  and explicit envelope senders.
- Exposes SDK client options for the API URL, retries, request timeouts, and cancellation.

## Requirements

- Payload CMS
- MailChannels account and Email API key

## Installation

1. Add `@mailchannels/payload-email` dependency to your project

```sh
# npm
$ npm install @mailchannels/payload-email

# yarn
$ yarn add @mailchannels/payload-email

# pnpm
$ pnpm add @mailchannels/payload-email
```

## Usage

Set `MAILCHANNELS_API_KEY` in the server environment and create the adapter in your Payload
configuration:

```ts
import { buildConfig } from "payload";
import { mailChannelsAdapter } from "@mailchannels/payload-email";

export default buildConfig({
  email: mailChannelsAdapter({
    apiKey: process.env.MAILCHANNELS_API_KEY!,
    defaultFromAddress: "acme@example.com",
    defaultFromName: "Acme Corporation"
  })
});
```

### Adapter options

| Option               | Required | Description                                                                                  |
| -------------------- | -------- | -------------------------------------------------------------------------------------------- |
| `apiKey`             | Yes      | MailChannels Email API key used to authenticate requests.                                    |
| `defaultFromAddress` | Yes      | Sender email address used when a message does not specify `from`.                            |
| `defaultFromName`    | Yes      | Sender display name used when a message does not specify `from`.                             |
| `sendMode`           | No       | Send immediately with `sync`, or queue in the background with `async` (default).             |
| `dryRun`             | No       | Render and validate without delivery; rejected unless `sendMode` is `sync`.                  |
| `baseUrl`            | No       | Override the API base URL (default: `https://api.mailchannels.net`).                         |
| `retry`              | No       | Number of retries for network errors and retryable HTTP responses (default: `false`).        |
| `retryOnTimeout`     | No       | Allow retries after a request timeout when retries remain (default: `false`).                |
| `timeout`            | No       | Timeout per request attempt in milliseconds (default: `120000`); `false` or `0` disables it. |
| `signal`             | No       | `AbortSignal` to cancel requests made by the client.                                         |
| `campaignId`         | No       | Add a campaign identifier to relevant webhook events.                                        |
| `tracking`           | No       | Configure click and open tracking, with optional custom tracking domains.                    |
| `transactional`      | No       | Defaults to `true`; set `false` for non-transactional mail.                                  |
| `unsubscribe`        | No       | Customize unsubscribe links, such as by setting a configured unsubscribe tracking domain.    |

Send messages through Payload:

```ts
await payload.sendEmail({
  to: "recipient@example.com",
  subject: "Hello from Payload",
  text: "This message was sent with MailChannels."
});
```

The configured default sender is used when `from` is omitted. To send immediately instead of using
the default queue, add `sendMode: "sync"` to the adapter options.

## Errors

Unsupported message settings, such as a null envelope sender, envelope recipient overrides, multiple
or non-RSA DKIM keys, unsupported attachment content, or an unsupported iCalendar format, cause the
adapter to reject with a Payload `APIError`. MailChannels API errors are also surfaced as
`APIError`s with a message formatted as `MailChannels error [<type>]: <message>` and the SDK error's
`statusCode`, or `500` if no status code is provided.

With the default `async` send mode, a successful response means the email was queued; it does not
confirm delivery.

## References

- [Payload Email documentation](https://payloadcms.com/docs/email/overview)
- [MailChannels Email API JavaScript quickstart](https://docs.mailchannels.com/email-api/javascript/quickstart)
- [Node.js SDK repository](https://github.com/mailchannels/mailchannels-email-api-sdk-js)
- [Package on npm](https://www.npmjs.com/package/@mailchannels/payload-email)

## License

[MIT License](LICENSE)

## Development

<details>
  <summary>Local development</summary>

```sh
# Install dependencies
pnpm install

# Prepare environment
pnpm build

# Develop with the playground
pnpm playground:dev

# Run Oxlint
pnpm lint

# Run Formatter
pnpm format

# Run Tests
pnpm test

# Run typecheck
pnpm test:types

# Release new version
pnpm release
```

</details>

<!-- oxfmt-ignore-start -->

<!-- Badges -->
[npm-version-src]: https://img.shields.io/npm/v/@mailchannels/payload-email/latest.svg
[npm-version-href]: https://npmjs.com/package/@mailchannels/payload-email

[npm-downloads-src]: https://img.shields.io/npm/dm/@mailchannels/payload-email.svg
[npm-downloads-href]: https://npmjs.com/package/@mailchannels/payload-email

[license-src]: https://img.shields.io/npm/l/@mailchannels/payload-email.svg
[license-href]: LICENSE

<!-- oxfmt-ignore-end -->
