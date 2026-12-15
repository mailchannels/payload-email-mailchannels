import type { EmailAdapter } from "payload";
import type {
  EmailsQueueResponse,
  EmailsSendOptions,
  EmailsSendResponse,
  MailChannelsClientOptions
} from "@mailchannels/sdk";

export type MailChannelsTransportSendOptions = Pick<
  EmailsSendOptions,
  "campaignId" | "tracking" | "transactional" | "unsubscribe"
> & {
  /**
   * Render the message without delivering it. Requires transport mode to be set to `sync`.
   */
  dryRun?: boolean;
};

export type MailChannelsAdapterSendMode = "sync" | "async";

export interface MailChannelsAdapterArgs<T extends MailChannelsAdapterSendMode = "async">
  extends MailChannelsClientOptions, MailChannelsTransportSendOptions {
  /**
   * The MailChannels Email API key.
   */
  apiKey: string;
  /**
   * The mode in which emails are sent.
   * @default "async"
   */
  sendMode?: T;
  /**
   * The default email address to use as the sender.
   */
  defaultFromAddress: string;
  /**
   * The default name to use as the sender.
   */
  defaultFromName: string;
}

export type MailChannelsEmailAdapter<T extends MailChannelsAdapterSendMode> = EmailAdapter<
  NonNullable<(T extends "sync" ? EmailsSendResponse : EmailsQueueResponse)["data"]>
>;
