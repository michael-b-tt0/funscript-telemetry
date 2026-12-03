import type { RecentBatch, RecentBatchEvent } from "../database/queries";
import { renderDashboardPage } from "./layout";

const utcFormat = new Intl.DateTimeFormat("en-GB", {
	dateStyle: "medium",
	timeStyle: "medium",
	timeZone: "UTC",
});

function escapeHtml(value: string): string {
	return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function renderTime(milliseconds: number): string {
	const date = new Date(milliseconds);
	return `<time datetime="${date.toISOString()}">${utcFormat.format(date)}</time>`;
}

function renderEvent(event: RecentBatchEvent): string {
	const metadata = [event.tool_id, event.file_name, event.phase, event.error_type, event.error_code]
		.filter((value) => value !== null)
		.map(escapeHtml)
		.join(" · ");
	return `<li>
		<strong>${escapeHtml(event.type.replaceAll("_", " "))}</strong>
		<span class="batch-secondary">${renderTime(event.occurred_at_ms)}</span>
		${metadata ? `<p>${metadata}</p>` : ""}
		${event.error_message === null ? "" : `<p>${escapeHtml(event.error_message)}</p>`}
		<code class="batch-secondary">${escapeHtml(event.event_id)}</code>
	</li>`;
}

function renderBatch(batch: RecentBatch): string {
	const location = [batch.region, batch.country, batch.continent].filter(Boolean).join(" · ");
	const context = [batch.browser_family, batch.os_family, batch.device_type]
		.map(escapeHtml)
		.join(" · ");
	const count = batch.events.length;
	return `<tr>
		<td>${renderTime(batch.received_at_ms)}</td>
		<td><code>${escapeHtml(batch.batch_id)}</code><span class="batch-secondary">Page load <code>${escapeHtml(batch.page_load_id)}</code></span></td>
		<td>${batch.app_version === null ? "Version unavailable" : `Version ${escapeHtml(batch.app_version)}`}<span class="batch-secondary">${context}</span></td>
		<td>${location ? escapeHtml(location) : "—"}</td>
		<td>${count === 0 ? "No events" : `<details><summary>${count} ${count === 1 ? "event" : "events"}</summary><ol class="batch-events">${batch.events.map(renderEvent).join("")}</ol></details>`}</td>
	</tr>`;
}

export function renderRecentBatches(batches: RecentBatch[]): string {
	const table =
		batches.length === 0
			? '<p class="batch-empty">No telemetry batches have been received.</p>'
			: `
		<div class="batches-scroll" tabindex="0" role="region" aria-label="Recent telemetry batches table">
			<table class="batches-table">
				<thead><tr><th scope="col">Received (UTC)</th><th scope="col">Batch ID</th><th scope="col">App and device</th><th scope="col">Location</th><th scope="col">Events (UTC)</th></tr></thead>
				<tbody>${batches.map(renderBatch).join("")}</tbody>
			</table>
		</div>`;
	return renderDashboardPage(
		"Recent batches",
		"batches",
		`
		<header class="page-header">
			<div>
				<p class="application">Funscript Modifier</p>
				<h1>Recent batches</h1>
				<p class="period">Newest 25 batches by receipt time. Expand a batch to see its events.</p>
			</div>
		</header>
		${table}`,
	);
}
