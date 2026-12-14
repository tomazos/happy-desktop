import { SidebarWeeklyQuota, type SidebarWeeklyQuotaRow } from "../../src/SidebarWeeklyQuota";
import { ComponentPage, DimensionRule, Specimen } from "../kit";

export const componentNumber = "C-396";

const balances: readonly SidebarWeeklyQuotaRow[] = [
    {
        service: "codex",
        providerId: "personal",
        label: "ChatGPT",
        remainingPercent: 73,
        text: "73%",
        detail: "73% left this week · Resets Fri 10:30 AM",
    },
    {
        service: "claude",
        providerId: "team",
        label: "Claude",
        remainingPercent: 12,
        text: "12%",
        detail: "12% left this week · Resets Tue 2:00 PM",
    },
    {
        service: "antigravity",
        providerId: "work",
        label: "Gemini",
        remainingPercent: 51,
        text: "51%",
        detail: "51% left this week · Resets Mon 9:10 AM",
    },
];

const partial: readonly SidebarWeeklyQuotaRow[] = [
    { ...balances[0]!, stale: true, detail: "73% left when last checked" },
    { ...balances[1]!, remainingPercent: 0, text: "0%", detail: "Resets Tue 2:00 PM" },
    {
        service: "antigravity",
        providerId: "work",
        label: "Gemini",
        text: "—",
        detail: "Weekly quota unavailable",
    },
];

const accounts: readonly SidebarWeeklyQuotaRow[] = [
    { ...balances[0]!, label: "ChatGPT · Personal" },
    {
        ...balances[0]!,
        providerId: "development",
        label: "ChatGPT · Development team",
        remainingPercent: 100,
        text: "100%",
        detail: "100% left this week · Resets Sun 5:30 AM",
    },
    ...balances.slice(1),
];

export function SidebarWeeklyQuotaPage() {
    return (
        <ComponentPage
            number={componentNumber}
            title="Sidebar weekly quota"
            summary="Each bar shows the weekly allowance left on one account. Hover or focus a row for its reset time."
        >
            <Specimen
                number="01"
                stage="app"
                label="Weekly balances"
                detail="24 px rows, 6 px bars"
            >
                <div data-screen="weekly" style={{ width: 288 }}>
                    <SidebarWeeklyQuota rows={balances} />
                    <DimensionRule label="288 px" />
                </div>
            </Specimen>
            <Specimen
                number="02"
                stage="app"
                label="Narrow sidebar"
                detail="Older reading, exhausted allowance and unknown balance"
            >
                <div data-screen="narrow" style={{ width: 220 }}>
                    <SidebarWeeklyQuota rows={partial} />
                    <DimensionRule label="220 px" />
                </div>
            </Specimen>
            <Specimen
                number="03"
                stage="app"
                label="Multiple accounts"
                detail="Scroll past the first three rows to see more accounts."
            >
                <div data-screen="accounts" style={{ width: 320 }}>
                    <SidebarWeeklyQuota rows={accounts} />
                    <DimensionRule label="320 px" />
                </div>
            </Specimen>
        </ComponentPage>
    );
}
