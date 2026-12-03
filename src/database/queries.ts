import startupSuccessRate from "../../queries/startup-success-rate.sql?raw";

interface Totals {
	page_loads: number;
	events: number;
	errors: number;
}

interface DailyActivity {
	day: string;
	events: number;
	errors: number;
}

interface ToolUsage {
	tool_id: string;
	runs: number;
}

interface StartupTotals {
	attempted_page_loads: number;
	successful_page_loads: number;
	startup_success_rate: number | null;
}

export async function getDashboardStats(db: D1Database, fromMs: number, toMs: number) {
	const receivedEvents = `FROM telemetry_batches AS batch
		JOIN telemetry_events AS event USING (batch_id)
		WHERE batch.received_at_ms >= ?1 AND batch.received_at_ms < ?2`;
	const [totals, activity, tools, startup] = await db.batch([
		db
			.prepare(`SELECT COUNT(DISTINCT batch.page_load_id) AS page_loads,
			COUNT(*) AS events, COUNT(*) FILTER (WHERE event.type = 'error') AS errors
			${receivedEvents}`)
			.bind(fromMs, toMs),
		db
			.prepare(`SELECT date(batch.received_at_ms / 1000.0, 'unixepoch') AS day,
			COUNT(*) AS events, COUNT(*) FILTER (WHERE event.type = 'error') AS errors
			${receivedEvents} GROUP BY day ORDER BY day`)
			.bind(fromMs, toMs),
		db
			.prepare(`SELECT event.tool_id, COUNT(*) AS runs
			${receivedEvents} AND event.type = 'tool_run' AND event.tool_id IS NOT NULL
			GROUP BY event.tool_id ORDER BY runs DESC, event.tool_id LIMIT 8`)
			.bind(fromMs, toMs),
		db.prepare(startupSuccessRate).bind(fromMs, toMs - 60 * 60 * 1000, null, null),
	]);

	return {
		totals: totals.results[0] as Totals,
		activity: activity.results as DailyActivity[],
		tools: tools.results as ToolUsage[],
		startup: startup.results[0] as StartupTotals,
	};
}

export type DashboardStats = Awaited<ReturnType<typeof getDashboardStats>>;

export interface RecentBatchEvent {
	event_id: string;
	type: string;
	occurred_at_ms: number;
	tool_id: string | null;
	file_name: string | null;
	phase: string | null;
	error_type: string | null;
	error_code: string | null;
	error_message: string | null;
}

interface RecentBatchRow {
	batch_id: string;
	page_load_id: string;
	received_at_ms: number;
	app_version: string | null;
	browser_family: string;
	os_family: string;
	device_type: string;
	country: string | null;
	continent: string | null;
	region: string | null;
	events_json: string;
}

export async function getRecentBatches(db: D1Database) {
	const { results } = await db
		.prepare(`WITH recent AS (
		SELECT batch_id, page_load_id, received_at_ms, app_version, browser_family,
			os_family, device_type, country, continent, region
		FROM telemetry_batches
		ORDER BY received_at_ms DESC, batch_id DESC
		LIMIT 25
	)
	SELECT recent.*, (
		SELECT json_group_array(json_object(
			'event_id', event.event_id, 'type', event.type, 'occurred_at_ms', event.occurred_at_ms,
			'tool_id', event.tool_id, 'file_name', event.file_name, 'phase', event.phase,
			'error_type', event.error_type, 'error_code', event.error_code, 'error_message', event.error_message
		) ORDER BY event.event_index)
		FROM telemetry_events AS event
		WHERE event.batch_id = recent.batch_id
	) AS events_json
	FROM recent
	ORDER BY received_at_ms DESC, batch_id DESC`)
		.all<RecentBatchRow>();
	return results.map(({ events_json, ...batch }) => ({
		...batch,
		events: JSON.parse(events_json) as RecentBatchEvent[],
	}));
}

export type RecentBatch = Awaited<ReturnType<typeof getRecentBatches>>[number];
