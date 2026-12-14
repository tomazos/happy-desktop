import type { DaemonConfig, MessageMetadata, MessageMode, Run } from "@slopus/happy-agent-client";
import { happyAgentModelCatalogProject } from "../happyAgent/happyAgentProject.js";
import type {
    HappyAgentConferenceProgress,
    HappyAgentConferenceSpeaker,
} from "../happyAgent/happyAgentTypes.js";
import { UserError } from "../types.js";
import {
    conferenceEventRead,
    type ConferenceEvent,
    type ConferenceRequest,
} from "./conferenceProtocol.js";
import type { TranscriptMessage } from "./projection.js";

interface ConferenceRound {
    readonly roundId: string;
    readonly index: number;
    readonly speakers: readonly HappyAgentConferenceSpeaker[];
    /** The opening event fixes display names, even if the model catalog changes mid-round. */
    readonly roster?: ConferenceEvent["participants"];
    readonly initialMode: MessageMode;
}

/** Only this connection can advance a turn it started. History alone never starts one. */
export interface ConferenceTurn extends ConferenceRound {
    readonly messageId: string;
    readonly progress: HappyAgentConferenceProgress;
    readonly request: ConferenceRequest;
    readonly echo: MessageMetadata & { happyConference: ConferenceEvent };
    readonly mode: MessageMode;
}

export function conferenceTurn(
    config: DaemonConfig,
    round: ConferenceRound,
    messageId: string,
    permissionMode: MessageMode["permissionMode"],
): ConferenceTurn {
    const { index, roundId, speakers } = round;
    const catalog = happyAgentModelCatalogProject(config);
    const speaker = speakers[index]!;
    const provider = catalog.providers.find(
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
    const { serviceTier } = round.initialMode;
    const request = { version: 2, roundId, index, participants: speakers } as const;
    const participants =
        round.roster ??
        speakers.map((row) => ({
            ...row,
            name:
                catalog.providers
                    .find((p) => p.id === row.providerId)
                    ?.models.find((m) => m.id === row.modelId)?.name ?? row.modelId,
        }));
    const progress = { index, count: speakers.length, modelName: participants[index]!.name };
    return {
        ...round,
        messageId,
        progress,
        request,
        echo: {
            happyConference: { ...request, ...progress, participants, effort: speaker.effort },
        },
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

/** Advance only when this speaker's event belongs to a successfully completed run. */
export function conferenceAdvance(
    turn: ConferenceTurn,
    runs: readonly Run[],
    messages: ReadonlyMap<string, TranscriptMessage>,
): "wait" | "end" | ConferenceRound {
    const sent = messages.get(turn.messageId);
    if (!sent) return "end";
    let index = runs.length - 1;
    while (runs[index]?.kind === "standalone") index--;
    const run = runs[index];
    if (sent.runId === null) return run?.status === "running" ? "end" : "wait";
    if (run?.id !== sent.runId) return "end";
    if (run.status === "running") return "wait";
    if (
        run.status !== "completed" ||
        (run.reason !== "completed" && run.reason !== null) ||
        turn.index + 1 === turn.speakers.length
    )
        return "end";

    const event = conferenceEventRead(sent.message);
    if (
        !event ||
        event.roundId !== turn.roundId ||
        event.index !== turn.index ||
        event.count !== turn.speakers.length ||
        !event.participants.every((row, i) => {
            const requested = turn.speakers[i]!;
            return (
                row.providerId === requested.providerId &&
                row.modelId === requested.modelId &&
                row.effort === requested.effort
            );
        })
    )
        return "end";
    let hasReply = false;
    for (const { runId, message } of messages.values()) {
        if (runId !== run.id && runId !== null) continue;
        if (
            message.id !== turn.messageId &&
            (message.role === "user" || conferenceEventRead(message))
        )
            return "end";
        if (
            runId === run.id &&
            message.role === "agent" &&
            message.metadata.senderAgentId === undefined &&
            message.content.some((block) => block.type === "text" && !!block.text.trim())
        )
            hasReply = true;
    }
    if (!hasReply)
        throw new UserError(
            `Conference stopped because ${turn.progress.modelName} returned no text.`,
        );
    return {
        roundId: turn.roundId,
        index: turn.index + 1,
        initialMode: turn.initialMode,
        speakers: turn.speakers,
        roster: event.participants,
    };
}
