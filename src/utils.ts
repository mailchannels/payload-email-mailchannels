import { Buffer } from "node:buffer";
import { APIError, type SendEmailOptions } from "payload";
import type { EmailsSendAttachment, EmailsSendDkim, EmailsSendRecipient } from "@mailchannels/sdk";

const decodeFilename = (filename: string) => {
  try {
    return decodeURIComponent(filename);
  } catch {
    return filename;
  }
};

export const parseAddress = (
  address: SendEmailOptions["to"]
): EmailsSendRecipient | string | undefined => {
  if (address === undefined) return;
  if (!address) return "";

  if (Array.isArray(address)) return parseAddress(address[0]);

  if (typeof address === "string") return address;

  if (!address.address) return "";

  return { email: address.address, name: address.name };
};

export const parseAddresses = (
  addresses?: SendEmailOptions["to"]
): (EmailsSendRecipient | string)[] | undefined => {
  if (!addresses) return;

  if (typeof addresses === "string") {
    return addresses
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (Array.isArray(addresses)) {
    return addresses.map((address) => parseAddress(address)!);
  }

  return [{ email: addresses.address || "", name: addresses.name || undefined }];
};

export const parseAttachments = (
  attachments: SendEmailOptions["attachments"]
): EmailsSendAttachment[] | undefined => {
  if (!attachments) return;

  return attachments.map((attachment): EmailsSendAttachment => {
    if (!attachment.filename || attachment.content === undefined) {
      throw new Error("Attachment is missing filename or content");
    }

    let content: string;

    if (typeof attachment.content === "string") {
      const encoding = (attachment.encoding as BufferEncoding) || "utf-8";

      content =
        encoding === "base64"
          ? attachment.content
          : Buffer.from(attachment.content, encoding).toString("base64");
    } else if (Buffer.isBuffer(attachment.content)) {
      content = attachment.content.toString("base64");
    } else {
      throw new APIError("Attachment content must be a string or Buffer", 400);
    }

    return {
      content,
      filename: decodeFilename(attachment.filename),
      type: attachment.contentType,
      contentId: attachment.cid
    };
  });
};

export const parseDkim = async (
  dkim: SendEmailOptions["dkim"]
): Promise<EmailsSendDkim | undefined> => {
  if (!dkim) return;

  if ("keys" in dkim) {
    throw new APIError("Multiple DKIM signatures are not supported", 400);
  }

  let privateKey: string | undefined;

  if (typeof dkim.privateKey === "string") {
    privateKey = dkim.privateKey;
  } else if (dkim.privateKey && "key" in dkim.privateKey && "passphrase" in dkim.privateKey) {
    try {
      const { createPrivateKey } = await import("node:crypto");
      privateKey = createPrivateKey({
        key: dkim.privateKey.key,
        passphrase: dkim.privateKey.passphrase
      })
        .export({ format: "pem", type: "pkcs1" })
        .toString();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ERR_CRYPTO_INCOMPATIBLE_KEY_OPTIONS") {
        throw new APIError("Only RSA private keys are supported for DKIM signing", 400);
      }
      throw new APIError((error as Error).message, 400);
    }
  }

  return {
    selector: dkim.keySelector,
    privateKey,
    domain: dkim.domainName
  };
};

export const parseHeaders = (
  headers: SendEmailOptions["headers"]
): Record<string, string> | undefined => {
  if (!headers) return;

  if (Array.isArray(headers)) {
    return headers.reduce<Record<string, string>>((acc, { key, value }) => {
      if (value == undefined) return acc;
      acc[key] = value.toString();
      return acc;
    }, {});
  }

  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? value.join(",")
        : value && typeof value === "object" && "value" in value
          ? String((value as { value: unknown }).value)
          : String(value)
    ])
  );
};

export const parseIcalEvent = (icalEvent: SendEmailOptions["icalEvent"]): EmailsSendAttachment => {
  if (typeof icalEvent === "string" || Buffer.isBuffer(icalEvent)) {
    const content = Buffer.isBuffer(icalEvent) ? icalEvent : Buffer.from(icalEvent);

    return {
      content: content.toString("base64"),
      filename: "invite.ics",
      type: "text/calendar"
    };
  }

  if (typeof icalEvent === "object" && icalEvent && "content" in icalEvent) {
    return parseAttachments([
      {
        filename: icalEvent.filename || "invite.ics",
        content: icalEvent.content,
        encoding: icalEvent.encoding,
        contentType: "text/calendar"
      }
    ])![0]!;
  }

  throw new APIError("Not supported icalEvent format", 400);
};
