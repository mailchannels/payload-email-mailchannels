import { describe, expect, it } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { Buffer } from "node:buffer";
import { Readable } from "node:stream";
import { APIError } from "payload";
import {
  parseAddress,
  parseAddresses,
  parseAttachments,
  parseDkim,
  parseHeaders,
  parseIcalEvent
} from "../src/utils";

describe("address parsers", () => {
  it("converts named addresses and preserves string addresses", () => {
    expect(parseAddress({ address: "person@example.com", name: "Person" })).toEqual({
      email: "person@example.com",
      name: "Person"
    });
    expect(parseAddress("person@example.com")).toBe("person@example.com");
  });

  it("handles empty and array addresses", () => {
    expect(parseAddress("")).toBe("");
    expect(parseAddress([{ address: "first@example.com" }, "second@example.com"])).toEqual({
      email: "first@example.com",
      name: undefined
    });
    expect(parseAddress({ address: "" })).toBe("");
  });

  it("splits and trims comma-separated recipients", () => {
    expect(parseAddresses("first@example.com, , second@example.com,")).toEqual([
      "first@example.com",
      "second@example.com"
    ]);
  });

  it("preserves empty fields in recipient objects", () => {
    expect(parseAddresses({ address: "", name: "" })).toEqual([{ email: "", name: undefined }]);
  });
});

describe("attachment parsers", () => {
  it("encodes string content and decodes filenames", () => {
    expect(
      parseAttachments([
        {
          filename: "report%20final.txt",
          content: "hello",
          contentType: "text/plain",
          cid: "report"
        },
        {
          filename: "encoded.txt",
          content: "aGVsbG8=",
          encoding: "base64"
        },
        {
          filename: "buffer.txt",
          content: Buffer.from("buffer content")
        }
      ])
    ).toEqual([
      {
        content: "aGVsbG8=",
        filename: "report final.txt",
        type: "text/plain",
        contentId: "report"
      },
      {
        content: "aGVsbG8=",
        filename: "encoded.txt",
        type: undefined,
        contentId: undefined
      },
      {
        content: Buffer.from("buffer content").toString("base64"),
        filename: "buffer.txt",
        type: undefined,
        contentId: undefined
      }
    ]);
  });

  it("preserves filenames with malformed URI escapes", () => {
    expect(parseAttachments([{ filename: "report%.txt", content: "hello" }])).toEqual([
      {
        content: "aGVsbG8=",
        filename: "report%.txt",
        type: undefined,
        contentId: undefined
      }
    ]);
  });

  it("rejects attachments without a filename or content", () => {
    expect(() => parseAttachments([{ filename: "", content: "body" }])).toThrow(
      "Attachment is missing filename or content"
    );
  });

  it("rejects readable stream attachment content", () => {
    expect(() =>
      parseAttachments([{ filename: "attachment.txt", content: Readable.from([]) }])
    ).toThrow(APIError);
  });

  it("encodes iCalendar text as a calendar attachment", () => {
    const event = "BEGIN:VCALENDAR";

    expect(parseIcalEvent(event)).toEqual({
      content: Buffer.from(event).toString("base64"),
      filename: "invite.ics",
      type: "text/calendar"
    });
  });

  it("encodes Buffer iCalendar content as a calendar attachment", () => {
    const event = Buffer.from("BEGIN:VCALENDAR");

    expect(parseIcalEvent(event)).toEqual({
      content: event.toString("base64"),
      filename: "invite.ics",
      type: "text/calendar"
    });
  });

  it("uses the default filename for object iCalendar events", () => {
    const event = "BEGIN:VCALENDAR";

    expect(parseIcalEvent({ content: event })).toEqual({
      content: Buffer.from(event).toString("base64"),
      filename: "invite.ics",
      type: "text/calendar",
      contentId: undefined
    });
  });

  it("rejects unsupported iCalendar values", () => {
    expect(() => parseIcalEvent(undefined)).toThrow(APIError);
  });
});

describe("header and DKIM parsers", () => {
  it("converts header arrays and joins multi-value headers", () => {
    expect(parseHeaders([{ key: "X-Trace", value: "trace-id" }])).toEqual({
      "X-Trace": "trace-id"
    });
    expect(parseHeaders({ "X-Values": ["first", "second"] })).toEqual({
      "X-Values": "first,second"
    });
  });

  it("converts scalar and prepared headers and skips undefined array values", () => {
    const date = new Date(0);

    expect(parseHeaders([{ key: "X-Empty", value: undefined }])).toEqual({});
    expect(
      parseHeaders({
        "X-Scalar": "trace-id",
        "X-Prepared": { value: 42 },
        "X-Date": date,
        "X-Null": null
      })
    ).toEqual({
      "X-Scalar": "trace-id",
      "X-Prepared": "42",
      "X-Date": date.toString(),
      "X-Null": "null"
    });
  });

  it("maps DKIM settings to the MailChannels shape", () => {
    expect(
      parseDkim({
        domainName: "example.com",
        keySelector: "mail",
        privateKey: "private-key"
      })
    ).toEqual({
      selector: "mail",
      privateKey: "private-key",
      domain: "example.com"
    });
  });

  it("rejects multiple DKIM keys", () => {
    expect(() => parseDkim({ keys: [] })).toThrow(APIError);
  });

  it("omits a private key that has no passphrase", () => {
    expect(
      parseDkim({
        domainName: "example.com",
        keySelector: "mail",
        privateKey: { key: "private-key" }
      })
    ).toEqual({
      selector: "mail",
      privateKey: undefined,
      domain: "example.com"
    });
  });

  it("rejects non-RSA DKIM private keys", () => {
    const { privateKey } = generateKeyPairSync("ec", {
      namedCurve: "prime256v1",
      privateKeyEncoding: {
        format: "pem",
        type: "sec1",
        cipher: "aes-256-cbc",
        passphrase: "test-passphrase"
      },
      publicKeyEncoding: { format: "pem", type: "spki" }
    });

    expect(() =>
      parseDkim({
        domainName: "example.com",
        keySelector: "mail",
        privateKey: { key: privateKey, passphrase: "test-passphrase" }
      })
    ).toThrow(APIError);
  });

  it("rethrows non-format DKIM private key errors", () => {
    let thrownError: unknown;

    try {
      parseDkim({
        domainName: "example.com",
        keySelector: "mail",
        privateKey: { key: "not a private key", passphrase: "test-passphrase" }
      });
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(Error);
    expect(thrownError).not.toBeInstanceOf(APIError);
  });
});
