import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type {
    Message,
    SendMessageRequest,
    SendMessageResponse,
    SystemMessage,
} from "@slopus/happy-agent-client";
import type { HappyAgentConferenceSpeaker } from "../happyAgent/happyAgentTypes.js";

/** A round sends selections only. The daemon resolves names and reads replies from history. */
export interface ConferenceRequest {
    readonly version: 2;
    readonly roundId: string;
    readonly index: number;
    readonly participants: readonly HappyAgentConferenceSpeaker[];
}

// The published SDK forwards request fields, but its send response predates conference events.
export type DesktopSendMessageRequest = SendMessageRequest & {
    happyConference?: ConferenceRequest;
};
export type DesktopSendMessageResponse =
    | SendMessageResponse
    | {
          message: SystemMessage & { runId?: string | null };
          cursor: SendMessageResponse["cursor"];
      };

const name = Type.String({ minLength: 1 });
const caption = {
    roundId: name,
    index: Type.Integer({ minimum: 0 }),
    count: Type.Integer({ minimum: 2 }),
    modelName: name,
    effort: name,
};
const eventSchema = Type.Object({
    version: Type.Literal(2),
    ...caption,
    participants: Type.Array(Type.Object({ providerId: name, modelId: name, effort: name, name })),
});
const legacySchema = Type.Object({ version: Type.Literal(1), ...caption });
export type ConferenceEvent = Static<typeof eventSchema>;

// The published event is immutable and projected with every streamed token.
const readEvents = new WeakMap<Message, ConferenceEvent>();

/** Read only the daemon-stamped protocol field, including on a pending system event. */
export function conferenceEventRead(message: Message): ConferenceEvent | undefined {
    if (message.role !== "system" && message.role !== "user") return undefined;
    if (!("happyConference" in message.metadata)) return undefined;
    const known = readEvents.get(message);
    if (known) return known;
    const event = message.metadata.happyConference;
    if (!Value.Check(eventSchema, event) || event.count !== event.participants.length)
        return undefined;
    const speaker = event.participants[event.index];
    if (!speaker || event.modelName !== speaker.name || event.effort !== speaker.effort)
        return undefined;
    if (message.role === "system") {
        if (event.index === 0) return undefined;
    } else if (
        event.index !== 0 ||
        event.roundId !== message.id ||
        message.delivery !== "queue" ||
        message.mode?.providerId !== speaker.providerId ||
        message.mode.modelId !== speaker.modelId ||
        message.mode.effort !== event.effort
    )
        return undefined;
    readEvents.set(message, event);
    return event;
}

/** V1 transcripts used synthetic user messages. Only replace our own queued continuations. */
export function conferenceCaptionRead(message: Message, currentUserId?: string) {
    const event = conferenceEventRead(message);
    if (event) return { ...event, modelId: event.participants[event.index]!.modelId };
    if (
        message.role !== "user" ||
        message.delivery !== "queue" ||
        message.metadata.senderAgentId !== undefined ||
        (message.metadata.userId !== undefined && message.metadata.userId !== currentUserId)
    )
        return undefined;
    const legacy = message.clientMetadata?.happyConference;
    if (
        legacy === undefined ||
        !Value.Check(legacySchema, legacy) ||
        !Number.isSafeInteger(legacy.count) ||
        legacy.index >= legacy.count ||
        !legacy.modelName.trim() ||
        message.mode?.effort !== legacy.effort
    )
        return undefined;
    return { ...legacy, modelId: message.mode.modelId };
}
