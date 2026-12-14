import type { HappyAgentProviderUsageSnapshot } from "happy-desktop-state";
import type { ComposerModelUsage } from "./ComposerModelControl";
import { localClockTime, localShortDate, localWeekdayShort } from "./localTime";

const services = { codex: "ChatGPT", claude: "Claude", antigravity: "Gemini" };

export type WeeklyQuota = {
    readonly service: keyof typeof services;
    readonly remainingPercent?: number;
    readonly text: string;
    readonly detail: string;
    readonly stale?: boolean;
};

export type WeeklyQuotaAccount = WeeklyQuota & {
    readonly label: string;
    readonly providerId: string;
    /** A group allowance only applies to the model IDs the provider listed. */
    readonly modelIds?: readonly string[];
};

function moment(at: number, now: number) {
    return `${localWeekdayShort(at)} ${localShortDate(at, now)}, ${localClockTime(at)}`;
}

function percentText(left: number) {
    if (left > 0 && left < 0.1) return "<0.1%";
    if (left < 100 && left > 99.9) return ">99.9%";
    return Math.round(left * 10) / 10 + "%";
}

/** The sidebar and conference editor use the same account, clock and reset rules. */
export function weeklyQuotasProject(
    snapshot: HappyAgentProviderUsageSnapshot,
    now: number,
): readonly WeeklyQuotaAccount[] {
    if (snapshot.forbidden) return [];
    const rows: WeeklyQuotaAccount[] = [];
    for (const service of ["codex", "claude", "antigravity"] as const) {
        const accounts = snapshot.providers.filter(
            (entry) => entry.subscription?.service === service,
        );
        for (const entry of accounts) {
            const { providerId, subscription } = entry;
            const group = subscription?.service === "antigravity" ? subscription : undefined;
            const week = group ? group.weekly : entry.usage?.weekly;
            const name = services[service];
            const base = {
                service,
                providerId,
                label: accounts.length > 1 ? name + " · " + providerId : name,
                ...(group ? { modelIds: group.modelIds } : {}),
            };
            const reset = week?.resetsAt;
            const expired = reset !== undefined && reset <= now;
            if (
                !week ||
                !Number.isFinite(week.usedPercent) ||
                expired ||
                entry.signIn === "signed_out"
            ) {
                const detail =
                    entry.signIn === "signed_out"
                        ? "Sign in to see weekly quota"
                        : expired
                          ? "Weekly quota reset · waiting for a new reading"
                          : entry.refreshing
                            ? "Checking weekly quota…"
                            : "Weekly quota unavailable";
                rows.push({ ...base, text: "—", detail });
                continue;
            }
            const remainingPercent = Math.max(0, Math.min(100, 100 - week.usedPercent));
            const text = percentText(remainingPercent);
            const sampled = week.capturedAt ?? entry.refreshedAt ?? entry.usage?.capturedAt;
            const stale = !!(
                snapshot.error ||
                entry.refreshError ||
                entry.error ||
                (sampled !== undefined && now - sampled > 15 * 60_000)
            );
            const detail = [
                text + " left this week",
                reset === undefined ? "Reset time unavailable" : "Resets " + moment(reset, now),
                ...(stale
                    ? [
                          sampled === undefined
                              ? "Last known balance"
                              : "Last read " + moment(sampled, now),
                      ]
                    : []),
            ].join(" · ");
            rows.push({ ...base, remainingPercent, text, detail, ...(stale ? { stale } : {}) });
        }
    }
    return rows;
}

export function weeklyQuotaForModel(
    usage: ComposerModelUsage | undefined,
    option: { providerId: string; modelId: string } | undefined,
): WeeklyQuota | undefined {
    if (!option) return undefined;
    return usage?.weeklyQuotas?.find(
        (row) =>
            row.providerId === option.providerId &&
            (row.modelIds === undefined || row.modelIds.includes(option.modelId)),
    );
}
