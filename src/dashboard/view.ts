import type { DashboardStats } from "../database/queries";
import { renderDashboardPage } from "./layout";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});
const numberFormat = new Intl.NumberFormat("en-GB");
const percentFormat = new Intl.NumberFormat("en-GB", {
	style: "percent",
	maximumFractionDigits: 1,
});

export function renderDashboard(
	stats: DashboardStats,
	start: Date,
	now: number,
	days: 7 | 30,
): string {
	const activity = new Map(stats.activity.map((day) => [day.day, day]));
	const daily = Array.from({ length: days }, (_, index) => {
		const day = new Date(start);
		day.setUTCDate(day.getUTCDate() + index);
		const counts = activity.get(day.toISOString().slice(0, 10));
		return {
			label: dateFormat.format(day),
			events: counts?.events ?? 0,
			errors: counts?.errors ?? 0,
		};
	});
	const chartData = JSON.stringify({ daily, tools: stats.tools }).replaceAll("<", "\\u003c");
	const rate = stats.startup.startup_success_rate;
	const startupDetail =
		rate === null
			? "No startup attempts in the reporting window"
			: `${numberFormat.format(stats.startup.successful_page_loads)} of ${numberFormat.format(stats.startup.attempted_page_loads)} attempts succeeded`;
	const period = `${dateFormat.formatRange(start, new Date(now))} · UTC`;
	const rangeNav = ([7, 30] as const)
		.map(
			(range) =>
				`<a href="/dashboard?days=${range}"${range === days ? ' aria-current="page"' : ""}>${range} days</a>`,
		)
		.join("");

	const content = `
		<header class="page-header">
			<div>
				<p class="application">Funscript Modifier</p>
				<h1>Telemetry dashboard</h1>
				<p class="period">${period}</p>
			</div>
			<nav class="range" aria-label="Date range">${rangeNav}</nav>
		</header>
		<dl class="metrics" aria-label="Telemetry summary">
			<div class="metric"><dt>Page loads</dt><dd><strong>${numberFormat.format(stats.totals.page_loads)}</strong><p>Distinct page loads with telemetry</p></dd></div>
			<div class="metric"><dt>Events received</dt><dd><strong>${numberFormat.format(stats.totals.events)}</strong><p>Unique events across all types</p></dd></div>
			<div class="metric"><dt>Errors</dt><dd><strong>${numberFormat.format(stats.totals.errors)}</strong><p>Reported startup and runtime errors</p></dd></div>
			<div class="metric"><dt>Startup success</dt><dd><strong>${rate === null ? "—" : percentFormat.format(rate)}</strong><p>${startupDetail}</p></dd></div>
		</dl>
		<div class="charts">
			<section class="chart-card" aria-labelledby="activity-title">
				<h2 id="activity-title">Daily activity</h2>
				<p>Events and errors by UTC receipt date</p>
				${stats.totals.events > 0 ? '<div class="canvas-wrap"><canvas id="activity" role="img" aria-label="Daily counts of received events and errors"></canvas></div>' : '<p class="empty">No telemetry received in this period.</p>'}
			</section>
			<section class="chart-card" aria-labelledby="tools-title">
				<h2 id="tools-title">Most-used tools</h2>
				<p>Top eight tools by recorded runs</p>
				${stats.tools.length > 0 ? '<div class="canvas-wrap"><canvas id="tools" role="img" aria-label="Recorded runs per tool"></canvas></div>' : '<p class="empty">No tool runs recorded in this period.</p>'}
			</section>
		</div>
		<p class="footnote">Startup success uses attempt time and excludes attempts from the past hour.</p>
		<script id="chart-data" type="application/json">${chartData}</script>`;
	return renderDashboardPage("Telemetry Dashboard", "overview", content, stats.totals.events > 0);
}
