import { afterEach, describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { APIError } from "payload";
import type { Payload } from "payload";
import { Emails, type EmailsQueueResponse, type EmailsSendResponse } from "@mailchannels/sdk";
import { mailChannelsAdapter } from "../src/adapter";

const sendResponse = {
  data: { requestId: "send-request" },
  error: null
} satisfies EmailsSendResponse;

const queueResponse = {
  data: { queuedAt: "2026-12-14T20:00:00.000Z", requestId: "queue-request" },
  error: null
} satisfies EmailsQueueResponse;

const createAdapter = (sendMode: "sync" | "async" = "sync", dryRun?: boolean) => {
  const adapterArgs = {
    apiKey: "test-api-key",
    defaultFromAddress: "default@example.com",
    defaultFromName: "Default Sender"
  };
  const adapter =
    sendMode === "sync"
      ? mailChannelsAdapter({ ...adapterArgs, sendMode, dryRun })
      : mailChannelsAdapter({ ...adapterArgs, sendMode });

  return adapter({ payload: {} as Payload });
};

describe("mailChannelsAdapter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends synchronously with the configured default sender", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const queue = vi.spyOn(Emails.prototype, "queue").mockResolvedValue(queueResponse);
    const adapter = createAdapter("sync");

    await expect(
      adapter.sendEmail({
        to: "recipient@example.com",
        subject: "Hello",
        text: "Plain text"
      })
    ).resolves.toEqual(sendResponse.data);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: { name: "Default Sender", email: "default@example.com" },
        to: ["recipient@example.com"],
        subject: "Hello",
        text: "Plain text",
        html: ""
      }),
      undefined
    );
    expect(queue).not.toHaveBeenCalled();
  });

  it("passes the dry-run option to synchronous sends", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const adapter = createAdapter("sync", true);

    await expect(
      adapter.sendEmail({ to: "recipient@example.com", subject: "Preview" })
    ).resolves.toEqual(sendResponse.data);

    expect(send).toHaveBeenCalledWith(expect.any(Object), true);
  });

  it("rejects dry runs with the default or async send mode", () => {
    const options = {
      apiKey: "test-api-key",
      defaultFromAddress: "default@example.com",
      defaultFromName: "Default Sender",
      dryRun: true
    } as const;

    expect(() => {
      mailChannelsAdapter(options);
    }).toThrow("dryRun requires sendMode to be 'sync'");

    expect(() => {
      mailChannelsAdapter({ ...options, sendMode: "async" });
    }).toThrow("dryRun requires sendMode to be 'sync'");
  });

  it("queues asynchronously and returns the queue data", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const queue = vi.spyOn(Emails.prototype, "queue").mockResolvedValue(queueResponse);
    const adapter = createAdapter("async");

    await expect(
      adapter.sendEmail({ to: "recipient@example.com", subject: "Hello" })
    ).resolves.toEqual(queueResponse.data);

    expect(queue).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
  });

  it("converts raw Payload message fields before sending", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      privateKeyEncoding: {
        format: "pem",
        type: "pkcs8",
        cipher: "aes-256-cbc",
        passphrase: "test-passphrase"
      },
      publicKeyEncoding: { format: "pem", type: "spki" }
    });
    const attachmentContent = Buffer.from("attachment content");
    const calendarContent = Buffer.from("BEGIN:VCALENDAR");
    const adapter = createAdapter();

    await expect(
      adapter.sendEmail({
        from: { address: "sender@example.com", name: "Sender" },
        replyTo: { address: "reply@example.com", name: "Reply" },
        to: [{ address: "recipient@example.com", name: "Recipient" }],
        cc: "copy@example.com, second-copy@example.com",
        bcc: { address: "hidden@example.com", name: "Hidden" },
        subject: "Raw message",
        text: Buffer.from("Plain body"),
        html: Buffer.from("<p>HTML body</p>"),
        headers: [{ key: "X-Trace", value: "trace-id" }],
        attachments: [
          {
            filename: "report%20final.txt",
            content: attachmentContent,
            contentType: "text/plain",
            cid: "report"
          }
        ],
        icalEvent: {
          filename: "meeting%20invite.ics",
          content: calendarContent
        },
        dkim: {
          domainName: "example.com",
          keySelector: "mail",
          privateKey: { key: privateKey, passphrase: "test-passphrase" }
        }
      })
    ).resolves.toEqual(sendResponse.data);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: { email: "sender@example.com", name: "Sender" },
        replyTo: { email: "reply@example.com", name: "Reply" },
        to: [{ email: "recipient@example.com", name: "Recipient" }],
        cc: ["copy@example.com", "second-copy@example.com"],
        bcc: [{ email: "hidden@example.com", name: "Hidden" }],
        subject: "Raw message",
        text: "Plain body",
        html: "<p>HTML body</p>",
        headers: { "X-Trace": "trace-id" },
        attachments: [
          {
            content: attachmentContent.toString("base64"),
            filename: "report final.txt",
            type: "text/plain",
            contentId: "report"
          },
          {
            content: calendarContent.toString("base64"),
            filename: "meeting invite.ics",
            type: "text/calendar",
            contentId: undefined
          }
        ],
        dkim: expect.objectContaining({
          selector: "mail",
          domain: "example.com",
          privateKey: expect.stringContaining("BEGIN RSA PRIVATE KEY")
        })
      }),
      undefined
    );
  });

  it("adds an iCalendar attachment when no other attachments are present", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const adapter = createAdapter();

    await expect(
      adapter.sendEmail({
        to: "recipient@example.com",
        icalEvent: "BEGIN:VCALENDAR"
      })
    ).resolves.toEqual(sendResponse.data);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [
          {
            content: Buffer.from("BEGIN:VCALENDAR").toString("base64"),
            filename: "invite.ics",
            type: "text/calendar"
          }
        ]
      }),
      undefined
    );
  });

  it("rejects a null envelope sender before calling MailChannels", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const adapter = createAdapter();

    const rejection = adapter.sendEmail({
      to: "recipient@example.com",
      envelope: { from: false }
    });

    await expect(rejection).rejects.toBeInstanceOf(APIError);
    await expect(rejection).rejects.toMatchObject({
      message: "A null envelope sender is not supported",
      status: 400
    });

    expect(send).not.toHaveBeenCalled();
  });

  it("uses an explicitly configured envelope sender", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const adapter = createAdapter();

    await expect(
      adapter.sendEmail({
        to: "recipient@example.com",
        envelope: { from: { address: "bounce@example.com", name: "Bounce" } }
      })
    ).resolves.toEqual(sendResponse.data);

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        envelopeFrom: { email: "bounce@example.com", name: "Bounce" }
      }),
      undefined
    );
  });

  it.each([
    ["to", { to: "envelope-to@example.com" }],
    ["cc", { cc: "envelope-cc@example.com" }],
    ["bcc", { bcc: "envelope-bcc@example.com" }]
  ] as const)("rejects envelope recipient overrides for %s", async (_field, envelope) => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue(sendResponse);
    const adapter = createAdapter();

    await expect(
      adapter.sendEmail({ to: "recipient@example.com", envelope })
    ).rejects.toMatchObject({
      message: "Overriding envelope recipients is not supported",
      status: 400
    });

    expect(send).not.toHaveBeenCalled();
  });

  it("converts MailChannels errors into API errors", async () => {
    const send = vi.spyOn(Emails.prototype, "send").mockResolvedValue({
      data: null,
      error: {
        message: "Recipient rejected",
        statusCode: 422,
        type: "validation_error",
        response: null
      }
    });
    const adapter = createAdapter();

    const rejection = adapter.sendEmail({ to: "recipient@example.com" });

    await expect(rejection).rejects.toBeInstanceOf(APIError);
    await expect(rejection).rejects.toMatchObject({
      message: "Error sending email: validation_error - Recipient rejected",
      status: 422
    });

    expect(send).toHaveBeenCalledOnce();
  });

  it("uses a 500 status when a MailChannels error omits its status code", async () => {
    const errorResponse: NonNullable<EmailsSendResponse["error"]> = {
      message: "Service unavailable",
      statusCode: 503,
      type: "api_error",
      response: null
    };
    expect(Reflect.deleteProperty(errorResponse, "statusCode")).toBe(true);

    vi.spyOn(Emails.prototype, "send").mockResolvedValue({
      data: null,
      error: errorResponse
    });
    const adapter = createAdapter();

    await expect(adapter.sendEmail({ to: "recipient@example.com" })).rejects.toMatchObject({
      message: "Error sending email: api_error - Service unavailable",
      status: 500
    });
  });
});
