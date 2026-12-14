import { useRef, useState } from "react";
import {
    ComposerConferenceControl,
    type ComposerConferenceOption,
    type ComposerConferenceSpeaker,
} from "../../src/ComposerConferenceControl";
import { ComponentPage, Specimen } from "../kit";

export const componentNumber = "C-395";

const options: readonly ComposerConferenceOption[] = [
    {
        providerId: "personal",
        providerType: "codex",
        modelId: "astra",
        name: "GPT-6 Astra",
        defaultEffort: "medium",
        efforts: [
            { level: "low", label: "Low" },
            { level: "medium", label: "Medium" },
            { level: "high", label: "High" },
        ],
        disabled: false,
    },
    {
        providerId: "work",
        providerType: "claude",
        modelId: "opus",
        name: "Opus 5.5",
        defaultEffort: "high",
        efforts: [
            { level: "high", label: "High" },
            { level: "max", label: "Maximum" },
        ],
        disabled: false,
    },
    {
        providerId: "google",
        providerType: "gemini",
        modelId: "flash",
        name: "Gemini Flash",
        defaultEffort: "default",
        efforts: [],
        disabled: false,
    },
];
const lineup = options.map(({ providerId, modelId, defaultEffort }) => ({
    providerId,
    modelId,
    effort: defaultEffort,
}));

function Example({
    configured,
    remembered,
    running,
    unavailable,
}: {
    configured?: boolean;
    remembered?: boolean;
    running?: boolean;
    unavailable?: boolean;
}) {
    const [speakers, setSpeakers] = useState<readonly ComposerConferenceSpeaker[]>(
        configured ? lineup : [],
    );
    const [speaking, setSpeaking] = useState(running);
    const last = useRef<readonly ComposerConferenceSpeaker[] | undefined>(
        configured || remembered ? lineup : undefined,
    );
    return (
        <ComposerConferenceControl
            current={lineup[0]}
            options={unavailable ? options.slice(0, 2) : options}
            speakers={speakers}
            readLastSpeakers={() => last.current}
            progress={
                speaking
                    ? { index: 1, count: speakers.length, modelName: options[1].name }
                    : undefined
            }
            onChange={(next) => {
                if (next.length) last.current = next;
                setSpeakers(next);
            }}
            onStop={() => setSpeaking(false)}
        />
    );
}

export function ComposerConferenceControlPage() {
    return (
        <ComponentPage
            number={componentNumber}
            title="Composer conference control"
            summary="Choose who answers each message and in what order. Each speaker gets a separate model and effort setting."
        >
            <Specimen
                number="01"
                label="Set up"
                detail="Open the editor to choose the first two speakers or add more."
                stage="surface"
            >
                <Example />
            </Specimen>
            <Specimen
                number="02"
                label="Ready"
                detail="Reorder the speakers, change effort or turn off the conference."
                stage="surface"
            >
                <Example configured />
            </Specimen>
            <Specimen
                number="03"
                label="Round in progress"
                detail="The second speaker is answering. Stop the round to edit the list."
                stage="surface"
            >
                <Example configured running />
            </Specimen>
            <Specimen
                number="04"
                label="Model unavailable"
                detail="A disconnected provider leaves a visible gap to repair before saving."
                stage="surface"
            >
                <Example configured unavailable />
            </Specimen>
            <Specimen
                number="05"
                label="Previous conference"
                detail="Setup starts with the last three speakers. The composer stays in single-model mode until you confirm."
                stage="surface"
            >
                <Example remembered />
            </Specimen>
        </ComponentPage>
    );
}
