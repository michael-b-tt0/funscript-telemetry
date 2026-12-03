import type { TelemetryBatch } from "../ingestion/validation";

type BatchGeography = Pick<
	IncomingRequestCfPropertiesGeographicInformation,
	"country" | "continent" | "region"
>;

export async function storeTelemetryBatch(
	db: D1Database,
	batch: TelemetryBatch,
	receivedAtMs: number,
	geography: BatchGeography | undefined,
) {
	const batchId = crypto.randomUUID();
	const { browser, os, deviceType, browserLanguage, appLanguage } = batch.environment;
	const insertBatch = db
		.prepare(`INSERT INTO telemetry_batches (
			batch_id, page_load_id, schema_version, app_version, sent_at_ms, received_at_ms,
			browser_family, browser_major_version, os_family, os_major_version, device_type,
			browser_language, app_language, display_json, country, continent, region
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
		.bind(
			batchId,
			batch.pageLoadId,
			batch.schemaVersion,
			batch.appVersion ?? null,
			Date.parse(batch.sentAt),
			receivedAtMs,
			browser.family,
			browser.majorVersion ?? null,
			os.family,
			os.majorVersion ?? null,
			deviceType,
			browserLanguage ?? null,
			appLanguage ?? null,
			JSON.stringify(batch.display),
			geography?.country ?? null,
			geography?.continent ?? null,
			geography?.region ?? null,
		);
	const insertEvent = db.prepare(`INSERT INTO telemetry_events (
		event_id, batch_id, event_index, occurred_at_ms, type, tool_id, file_name,
		phase, error_type, error_code, error_message
	) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (event_id) DO NOTHING`);
	const eventInserts = batch.events.map((event, index) => {
		const error = event.type === "error" ? event : undefined;
		return insertEvent.bind(
			event.eventId,
			batchId,
			index,
			Date.parse(event.occurredAt),
			event.type,
			event.type === "tool_run" ? event.toolId : null,
			event.type === "script_download" ? event.fileName : null,
			error?.phase ?? null,
			error?.errorType ?? null,
			error?.code ?? null,
			error?.message ?? null,
		);
	});
	const discardEmptyBatch = db
		.prepare(`DELETE FROM telemetry_batches WHERE batch_id = ?1
			AND NOT EXISTS (SELECT 1 FROM telemetry_events WHERE batch_id = ?1)`)
		.bind(batchId);

	await db.batch([insertBatch, ...eventInserts, discardEmptyBatch]);
}
