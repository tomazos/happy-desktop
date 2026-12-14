import { useId, useState } from "react";
import { Button } from "./Button";
import { type ComposerModelUsageWatch, useComposerModelUsage } from "./ComposerModelControl";
import { Modal } from "./Modal";
import { ModalOverlay, ModalOverlayPresence } from "./ModalOverlay";
import { Select } from "./Select";
import { Tooltip } from "./Tooltip";
import { type WeeklyQuota, weeklyQuotaForModel } from "./WeeklyQuota";

export type ComposerConferenceOption = {
    providerId: string;
    providerName?: string;
    providerType: string;
    modelId: string;
    name: string;
    disabled: boolean;
    efforts: readonly { level: string; label: string }[];
    defaultEffort: string;
    rememberedEffort?: string;
};

export type ComposerConferenceSpeaker = {
    providerId: string;
    modelId: string;
    effort: string;
};

export type ComposerConferenceProgress = {
    /** Zero-based position of the speaker currently answering. */
    index: number;
    count: number;
    modelName: string;
};

type Model = Pick<ComposerConferenceSpeaker, "providerId" | "modelId">;
type SpeakerRow = { id: number; speaker: ComposerConferenceSpeaker };

export type ComposerConferenceControlProps = {
    options: readonly ComposerConferenceOption[];
    current: Model & { effort?: string };
    speakers: readonly ComposerConferenceSpeaker[];
    /** Read only on opening an unconfigured composer, never while editing. */
    readLastSpeakers?: () => readonly ComposerConferenceSpeaker[] | undefined;
    /** Shared account readings, followed only while the setup dialog is mounted. */
    usageWatch?: ComposerModelUsageWatch | undefined;
    progress?: ComposerConferenceProgress;
    disabled?: boolean;
    /** An empty list returns the composer to single-model mode. */
    onChange: (speakers: readonly ComposerConferenceSpeaker[]) => void;
    onStop?: () => void;
};

function modelKey(model: Model) {
    return JSON.stringify([model.providerId, model.modelId]);
}

function optionFor<T extends Model>(options: readonly T[], model: Model) {
    return options.find((o) => o.providerId === model.providerId && o.modelId === model.modelId);
}

function supports(option: ComposerConferenceOption, effort: string) {
    return option.efforts.length === 0
        ? effort === option.defaultEffort
        : option.efforts.some((e) => e.level === effort);
}

function available(
    options: readonly ComposerConferenceOption[],
    speaker: ComposerConferenceSpeaker,
) {
    const option = optionFor(options, speaker);
    return !!option && !option.disabled && supports(option, speaker.effort);
}

function pick(option: ComposerConferenceOption, preferred?: string): ComposerConferenceSpeaker {
    const effort = [preferred, option.rememberedEffort, option.defaultEffort].find(
        (value) => value !== undefined && supports(option, value),
    );
    return {
        providerId: option.providerId,
        modelId: option.modelId,
        effort: effort ?? option.efforts[0]?.level ?? option.defaultEffort,
    };
}

// Prefer another provider, then another model. A model can appear twice at different efforts.
function nextOption(
    options: readonly ComposerConferenceOption[],
    speakers: readonly ComposerConferenceSpeaker[],
) {
    const enabled = options.filter((o) => !o.disabled);
    const providers = new Set(speakers.map((s) => optionFor(options, s)?.providerType));
    return (
        enabled.find((o) => !providers.has(o.providerType)) ??
        enabled.find((o) => !optionFor(speakers, o)) ??
        enabled[0]
    );
}

function initialSpeakers({
    options,
    current,
    speakers,
    readLastSpeakers,
}: ComposerConferenceControlProps) {
    if (speakers.length) return speakers;
    const last = readLastSpeakers?.();
    if (last && last.length >= 2) return last;
    const selected = optionFor(options, current);
    const first = selected && !selected.disabled ? selected : options.find((o) => !o.disabled);
    if (!first) return [];
    const speaker = pick(first, first === selected ? current.effort : undefined);
    return [speaker, pick(nextOption(options, [speaker]) ?? first)];
}

/** C-395 Conference — the applied list lives in the chat. Only the open dialog owns a draft. */
export function ComposerConferenceControl(props: ComposerConferenceControlProps) {
    const [open, setOpen] = useState(false);
    const [rows, setRows] = useState<SpeakerRow[]>([]);
    const { speakers, options, progress } = props;
    const active = !!progress || speakers.length > 0;
    const invalid = speakers.some((s) => !available(options, s));
    const label = progress
        ? `Conference · ${progress.index + 1}/${progress.count}`
        : invalid
          ? "Review conference"
          : `Conference · ${speakers.length}`;
    const hint = progress
        ? "Speaking now · " + progress.modelName
        : invalid
          ? "A model or effort is unavailable. Edit conference."
          : active
            ? speakers.map((s) => optionFor(options, s)?.name ?? s.modelId).join(" → ")
            : "Set up conference";
    return (
        <>
            <Tooltip label={hint}>
                <Button
                    aria-expanded={open}
                    aria-haspopup="dialog"
                    aria-live="polite"
                    aria-label={active ? label : hint}
                    className="happy-conference-trigger"
                    disabled={!progress && props.disabled}
                    icon={invalid && !progress ? "alert" : "users"}
                    iconOnly={!active}
                    onClick={() => {
                        // The dialog can reopen before its exit animation has unmounted it.
                        setRows(initialSpeakers(props).map((speaker, id) => ({ id, speaker })));
                        setOpen(true);
                    }}
                    size="small"
                    variant={active ? "secondary" : "ghost"}
                    working={!!progress}
                >
                    {active ? label : null}
                </Button>
            </Tooltip>
            <ModalOverlayPresence open={open}>
                <ConferenceDialog
                    {...props}
                    rows={rows}
                    setRows={setRows}
                    close={() => setOpen(false)}
                />
            </ModalOverlayPresence>
        </>
    );
}

function ConferenceQuota({ quota, index }: { quota: WeeklyQuota | undefined; index: number }) {
    const left = quota?.remainingPercent;
    const detail = quota?.detail ?? "Weekly quota unavailable";
    const name = `Speaker ${index + 1}`;
    return (
        <div className="happy-conference__quota">
            {index === 0 && <span>Weekly quota</span>}
            <Tooltip align="end" label={detail}>
                <span
                    className="happy-conference__balance"
                    data-happy-desktop-ui="conference-weekly-quota"
                    data-stale={quota?.stale ? "" : undefined}
                    role={left === undefined ? "img" : "meter"}
                    aria-label={left === undefined ? `${name} · ${detail}` : `${name} weekly quota`}
                    aria-valuenow={left}
                    aria-valuetext={left === undefined ? undefined : detail}
                    tabIndex={0}
                >
                    {quota && left !== undefined ? quota.text + " left" : "—"}
                </span>
            </Tooltip>
        </div>
    );
}

function ConferenceDialog(
    props: ComposerConferenceControlProps & {
        rows: SpeakerRow[];
        setRows: (rows: SpeakerRow[]) => void;
        close: () => void;
    },
) {
    const { options, speakers, rows, setRows, progress, disabled, close, onStop } = props;
    const formId = useId();
    const usage = useComposerModelUsage(props.usageWatch);
    // Another client can start a round. Never attribute its responses to an unsaved draft.
    const visibleRows = progress ? speakers.map((speaker, id) => ({ id, speaker })) : rows;
    const draft = rows.map((row) => row.speaker);
    const next = nextOption(options, draft);
    const invalid = draft.some((s) => !available(options, s));
    const modelOptions = options.map((o) => ({
        value: modelKey(o),
        label: options.some((other) => other !== o && other.name === o.name)
            ? o.name + " · " + (o.providerName || o.providerId)
            : o.name,
        disabled: o.disabled,
    }));

    function move(index: number, offset: number) {
        const reordered = rows.slice();
        const [row] = reordered.splice(index, 1);
        if (row) reordered.splice(index + offset, 0, row);
        setRows(reordered);
    }

    function apply(value: readonly ComposerConferenceSpeaker[]) {
        props.onChange(value);
        close();
    }

    return (
        <ModalOverlay onDismiss={close}>
            <Modal
                title="Conference"
                icon="users"
                size="large"
                frame="anchored"
                anchorHeight={440}
                onClose={close}
                footer={
                    progress ? (
                        onStop && (
                            <Button
                                icon="stop"
                                variant="danger"
                                onClick={() => {
                                    onStop();
                                    close();
                                }}
                            >
                                Stop round
                            </Button>
                        )
                    ) : (
                        <>
                            {speakers.length > 0 && (
                                <Button
                                    variant="secondary"
                                    disabled={disabled}
                                    onClick={() => apply([])}
                                >
                                    Turn off
                                </Button>
                            )}
                            <Button
                                disabled={disabled || invalid || rows.length < 2}
                                onClick={() => apply(draft)}
                            >
                                {speakers.length ? "Save changes" : "Use conference"}
                            </Button>
                        </>
                    )
                }
            >
                <div className="happy-conference">
                    <span role="status">
                        {progress
                            ? `${progress.modelName} is replying · ${progress.index + 1} of ${progress.count}`
                            : "Each message starts a round. Models reply in order, sharing the chat, attachments and earlier replies."}
                    </span>
                    <div className="happy-conference__list" role="list" aria-label="Speaking order">
                        {visibleRows.map(({ id, speaker }, index) => {
                            const option = optionFor(options, speaker);
                            const name = "Speaker " + (index + 1);
                            const modelAvailable = option && !option.disabled;
                            const quota = weeklyQuotaForModel(
                                usage,
                                modelAvailable ? option : undefined,
                            );
                            const effortAvailable = option && supports(option, speaker.effort);
                            const efforts =
                                option?.efforts.map((e) => ({ value: e.level, label: e.label })) ??
                                [];
                            if (option && !efforts.length)
                                efforts.push({ value: option.defaultEffort, label: "Default" });
                            function replace(nextSpeaker: ComposerConferenceSpeaker) {
                                setRows(
                                    rows.map((row) =>
                                        row.id === id ? { id, speaker: nextSpeaker } : row,
                                    ),
                                );
                            }
                            return (
                                <div
                                    className="happy-conference__row"
                                    role="listitem"
                                    key={id}
                                    aria-current={progress?.index === index ? "step" : undefined}
                                >
                                    <span className="happy-conference__number">
                                        <span>{index + 1}</span>
                                    </span>
                                    <Select
                                        id={formId + "-model-" + id}
                                        label={index === 0 ? "Model" : undefined}
                                        aria-label={name + " model"}
                                        className="happy-conference__model"
                                        disabled={disabled || !!progress}
                                        value={modelAvailable ? modelKey(option) : ""}
                                        placeholder={
                                            modelAvailable
                                                ? undefined
                                                : (option?.name || speaker.modelId) +
                                                  " (unavailable)"
                                        }
                                        options={modelOptions}
                                        onValueChange={(value) => {
                                            const selected = options.find(
                                                (o) => modelKey(o) === value,
                                            );
                                            if (selected) replace(pick(selected));
                                        }}
                                    />
                                    <Select
                                        id={formId + "-effort-" + id}
                                        label={index === 0 ? "Effort" : undefined}
                                        aria-label={name + " effort"}
                                        className="happy-conference__effort"
                                        disabled={
                                            disabled ||
                                            !!progress ||
                                            !modelAvailable ||
                                            (effortAvailable && !option.efforts.length)
                                        }
                                        value={effortAvailable ? speaker.effort : ""}
                                        placeholder={effortAvailable ? undefined : "Unavailable"}
                                        options={efforts}
                                        onValueChange={(effort) => replace({ ...speaker, effort })}
                                    />
                                    {props.usageWatch && (
                                        <ConferenceQuota index={index} quota={quota} />
                                    )}
                                    {!progress && (
                                        <div className="happy-conference__actions">
                                            <Tooltip label="Move up">
                                                <Button
                                                    icon="arrow-up"
                                                    aria-label={`Move speaker ${index + 1} up`}
                                                    iconOnly
                                                    size="small"
                                                    variant="ghost"
                                                    disabled={disabled || !index}
                                                    onClick={() => move(index, -1)}
                                                />
                                            </Tooltip>
                                            <Tooltip label="Move down">
                                                <Button
                                                    icon="arrow-down"
                                                    aria-label={`Move speaker ${index + 1} down`}
                                                    iconOnly
                                                    size="small"
                                                    variant="ghost"
                                                    disabled={disabled || index === rows.length - 1}
                                                    onClick={() => move(index, 1)}
                                                />
                                            </Tooltip>
                                            <Tooltip label="Remove" align="end">
                                                <Button
                                                    icon="trash"
                                                    aria-label={`Remove speaker ${index + 1}`}
                                                    iconOnly
                                                    size="small"
                                                    variant="ghost"
                                                    disabled={disabled || rows.length <= 2}
                                                    onClick={() =>
                                                        setRows(rows.filter((row) => row.id !== id))
                                                    }
                                                />
                                            </Tooltip>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    {!progress && (
                        <>
                            <Button
                                icon="plus"
                                size="small"
                                variant="secondary"
                                disabled={disabled || !next}
                                onClick={() => {
                                    if (next)
                                        setRows([
                                            ...rows,
                                            {
                                                id: Math.max(0, ...rows.map((row) => row.id)) + 1,
                                                speaker: pick(next),
                                            },
                                        ]);
                                }}
                            >
                                Add speaker
                            </Button>
                            {(!next || invalid) && (
                                <span className="happy-conference__alert" role="alert">
                                    {!next
                                        ? "Connect a provider to choose models."
                                        : "Choose an available model and effort for each speaker."}
                                </span>
                            )}
                        </>
                    )}
                </div>
            </Modal>
        </ModalOverlay>
    );
}
