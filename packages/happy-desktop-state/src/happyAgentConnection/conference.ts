import type { DaemonConfig, MessageMode, Run } from "@slopus/happy-agent-client";
import { happyAgentModelCatalogProject } from "../happyAgent/happyAgentProject.js";
import type {
    HappyAgentConferenceProgress,
    HappyAgentConferenceSpeaker,
} from "../happyAgent/happyAgentTypes.js";
import { UserError } from "../types.js";
import { conferenceHandoffText, type ConferenceMetadata } from "./conferenceHandoff.js";
import type { TranscriptMessage } from "./projection.js";
import type { SendMessageInput } from "./types.js";

interface ConferenceRound {
    readonly roundId: string;
    readonly question: string;
    /** A provider switch can reduce images to just their metadata in history. */
    readonly attachments: SendMessageInput["content"];
    readonly speakers: readonly HappyAgentConferenceSpeaker[];
    readonly initialMode: MessageMode;
    readonly previous: readonly { readonly modelName: string; readonly text: string }[];
}

/** Only this connection can advance a turn it started. History alone never starts one. */
export interface ConferenceTurn extends ConferenceRound {
    readonly messageId: string;
    readonly progress: HappyAgentConferenceProgress;
    readonly metadata: ConferenceMetadata;
    readonly mode: MessageMode;
}

export function conferenceTurn(
    config: DaemonConfig,
    round: ConferenceRound,
    messageId: string,
    permissionMode: MessageMode["permissionMode"],
): ConferenceTurn {
    const index = round.previous.length;
    const speaker = round.speakers[index]!;
    const provider = happyAgentModelCatalogProject(config).providers.find(
        (item) =>
            item.id === speaker.providerId &&
            item.enabled &&
            !item.hidden &&
            item.disabledReason === undefined,
    );
    const model = provider?.models.find((item) => item.id === speaker.modelId);
    if (
        model === undefined ||
        provider?.hiddenModels.includes(speaker.modelId) ||
        !(model.thinkingLevels.length
            ? model.thinkingLevels.includes(speaker.effort)
            : model.defaultThinkingLevel === speaker.effort)
    ) {
        throw new UserError(
            `Speaker ${index + 1} is unavailable. Edit the conference before sending.`,
        );
    }
    const progress = { index, count: round.speakers.length, modelName: model.name };
    const { serviceTier } = round.initialMode;
    return {
        ...round,
        messageId,
        progress,
        metadata: { version: 1, roundId: round.roundId, ...progress, effort: speaker.effort },
        mode: {
            providerId: speaker.providerId,
            modelId: speaker.modelId,
            effort: speaker.effort,
            serviceTier: model.serviceTierOptions.some((option) => option.id === serviceTier)
                ? serviceTier
                : null,
            // A change to Full Access during a round must not elevate its later speakers.
            permissionMode:
                permissionMode === "full_access"
                    ? round.initialMode.permissionMode
                    : permissionMode,
        },
    };
}

export function conferencePrompt(turn: ConferenceTurn): SendMessageInput {
    const text = conferenceHandoffText({
        ...turn.progress,
        question: turn.question,
        previous: turn.previous,
    });
    return turn.attachments?.length
        ? { text, content: [{ type: "text", text }, ...turn.attachments] }
        : { text };
}

/**
 * Wait for the exact user message to be taken by a real turn. Idle indicators,
 * send acknowledgments and standalone history entries are not turn boundaries.
 */
export function conferenceAdvance(
    turn: ConferenceTurn,
    runs: readonly Run[],
    messages: ReadonlyMap<string, TranscriptMessage>,
): "wait" | "end" | ConferenceRound {
    const sent = messages.get(turn.messageId);
    if (sent?.message.role !== "user") return "end";
    let index = runs.length - 1;
    while (runs[index]?.kind === "standalone") index--;
    const run = runs[index];
    if (sent.runId === null) return run?.status === "running" ? "end" : "wait";
    if (run?.id !== sent.runId) return "end";
    if (run.status === "running") return "wait";
    if (
        run.status !== "completed" ||
        (run.reason !== "completed" && run.reason !== null) ||
        turn.progress.index + 1 === turn.progress.count
    )
        return "end";

    const replies = [];
    for (const { runId, message } of messages.values()) {
        if (
            message.role === "user" &&
            message.id !== turn.messageId &&
            (runId === run.id || runId === null)
        )
            return "end";
        if (
            runId === run.id &&
            message.role === "agent" &&
            message.metadata.senderAgentId === undefined
        )
            replies.push(message);
    }
    const text = replies
        .sort((left, right) => left.createdAt - right.createdAt)
        .flatMap((message) =>
            message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])),
        )
        .join("\n")
        .trim();
    if (!text)
        throw new UserError(
            `Conference stopped because ${turn.progress.modelName} returned no text.`,
        );
    return {
        roundId: turn.roundId,
        initialMode: turn.initialMode,
        speakers: turn.speakers,
        attachments: turn.attachments,
        question: turn.question,
        previous: [...turn.previous, { modelName: turn.progress.modelName, text }],
    };
}
