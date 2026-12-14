import { Tooltip } from "./Tooltip";
import type { WeeklyQuota } from "./WeeklyQuota";

export type SidebarWeeklyQuotaRow = WeeklyQuota & {
    readonly providerId: string;
    readonly label: string;
};

export interface SidebarWeeklyQuotaProps {
    readonly rows: readonly SidebarWeeklyQuotaRow[];
}

/** C-396 SidebarWeeklyQuota — the remaining share of each account's weekly limit. */
export function SidebarWeeklyQuota({ rows }: SidebarWeeklyQuotaProps) {
    if (!rows.length) return null;
    const multiple = new Set(rows.map((row) => row.service)).size < rows.length;
    return (
        <section
            aria-label="Weekly quota remaining"
            className="happy-sidebar-quota"
            data-happy-desktop-ui="sidebar-weekly-quota"
            data-multiple={multiple ? "" : undefined}
        >
            <span className="happy-sidebar-quota__heading">Weekly quota left</span>
            <div className="happy-sidebar-quota__viewport">
                <div className="happy-sidebar-quota__list">
                    {rows.map((row) => (
                        <QuotaRow key={row.providerId} row={row} />
                    ))}
                </div>
            </div>
        </section>
    );
}

function QuotaRow({ row }: { row: SidebarWeeklyQuotaRow }) {
    const left = row.remainingPercent;
    const detail = `${row.label} · ${row.detail}`;
    return (
        <Tooltip label={detail} className="happy-sidebar-quota__hint">
            <span
                className="happy-sidebar-quota__row"
                data-happy-desktop-ui="sidebar-weekly-quota-row"
                data-service={row.service}
                data-stale={row.stale ? "" : undefined}
                data-unavailable={left === undefined ? "" : undefined}
                role={left === undefined ? "img" : "meter"}
                aria-label={left === undefined ? detail : row.label}
                aria-valuemin={left === undefined ? undefined : 0}
                aria-valuemax={left === undefined ? undefined : 100}
                aria-valuenow={left}
                aria-valuetext={left === undefined ? undefined : row.detail}
                tabIndex={0}
            >
                <span className="happy-sidebar-quota__name">{row.label}</span>
                <span className="happy-sidebar-quota__track">
                    {left !== undefined && (
                        <span className="happy-sidebar-quota__fill" style={{ width: `${left}%` }} />
                    )}
                </span>
                <span className="happy-sidebar-quota__value">{row.text}</span>
            </span>
        </Tooltip>
    );
}
