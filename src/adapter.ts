import { APIError } from "payload";
import { Emails, MailChannelsClient } from "@mailchannels/sdk";
import {
  parseAddress,
  parseAddresses,
  parseAttachments,
  parseDkim,
  parseHeaders,
  parseIcalEvent
} from "./utils";
import type {
  MailChannelsAdapterArgs,
  MailChannelsAdapterSendMode,
  MailChannelsEmailAdapter
} from "./types";

export const mailChannelsAdapter = <T extends MailChannelsAdapterSendMode = "async">(
  args: MailChannelsAdapterArgs<T>
): MailChannelsEmailAdapter<T> => {
  const {
    apiKey,
    defaultFromAddress,
    defaultFromName,
    sendMode = "async",
    dryRun,
    tracking,
    transactional,
    unsubscribe,
    campaignId,
    ...clientOptions
  } = args;

  if (dryRun && sendMode !== "sync") {
    throw new TypeError("dryRun requires sendMode to be 'sync'");
  }

  const adapter: MailChannelsEmailAdapter<T> = () => {
    const client = new MailChannelsClient(apiKey, clientOptions);
    const emails = new Emails(client);

    const sendMail = sendMode === "sync" ? emails.send.bind(emails) : emails.queue.bind(emails);

    return {
      name: "mailchannels",
      defaultFromAddress,
      defaultFromName,
      sendEmail: async (message) => {
        const hasExplicitEnvelopeFrom = message?.envelope?.from !== undefined;
        const hasExplicitEnvelopeRecipients =
          message?.envelope?.to !== undefined ||
          message?.envelope?.cc !== undefined ||
          message?.envelope?.bcc !== undefined;

        let attachments = parseAttachments(message.attachments);

        if (message.icalEvent) {
          const icalAttachment = parseIcalEvent(message.icalEvent);
          attachments = attachments ? [...attachments, icalAttachment] : [icalAttachment];
        }

        if (message.envelope?.from === false) {
          throw new APIError("A null envelope sender is not supported", 400);
        }

        if (hasExplicitEnvelopeRecipients) {
          throw new APIError("Overriding envelope recipients is not supported", 400);
        }

        const sdkResponse = await sendMail(
          {
            from: parseAddress(message.from) ?? {
              name: defaultFromName,
              email: defaultFromAddress
            },
            replyTo: parseAddress(message.replyTo),
            to: parseAddresses(message.to)!,
            cc: parseAddresses(message.cc),
            bcc: parseAddresses(message.bcc),
            subject: message.subject || "",
            text: message.text?.toString() || "",
            html: message.html?.toString() || "",
            headers: parseHeaders(message.headers),
            attachments,
            dkim: await parseDkim(message.dkim),
            envelopeFrom: hasExplicitEnvelopeFrom
              ? parseAddress(message.envelope?.from)
              : undefined,
            tracking,
            transactional,
            unsubscribe,
            campaignId
          },
          dryRun
        );

        if (sdkResponse.error) {
          throw new APIError(
            `Error sending email: ${sdkResponse.error.type} - ${sdkResponse.error.message}`,
            sdkResponse.error.statusCode ?? 500
          );
        }

        return sdkResponse.data;
      }
    };
  };

  return adapter;
};
