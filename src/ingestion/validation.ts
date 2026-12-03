import { Validator, type Schema } from "@cfworker/json-schema";
import schema from "../../telemetry.schema.json";

type TelemetryEvent = { eventId: string; occurredAt: string } & (
	| { type: "startup_attempt" | "startup_success" }
	| { type: "tool_run"; toolId: string }
	| { type: "script_download"; fileName: string }
	| {
			type: "error";
			phase: "startup" | "runtime";
			errorType: string;
			code?: string;
			message?: string;
	  }
);

export interface TelemetryBatch {
	schemaVersion: number;
	pageLoadId: string;
	appVersion?: string;
	sentAt: string;
	environment: {
		browser: { family: string; majorVersion?: number };
		os: { family: string; majorVersion?: number };
		deviceType: string;
		browserLanguage?: string;
		appLanguage?: string;
	};
	display: object;
	events: TelemetryEvent[];
}

const validator = new Validator(schema as Schema, "2020-12");

function isCanonicalTimestamp(value: string): boolean {
	const time = Date.parse(value);
	return Number.isFinite(time) && new Date(time).toISOString() === value;
}

export function isTelemetryBatch(value: unknown): value is TelemetryBatch {
	if (!validator.validate(value).valid) {
		return false;
	}

	const batch = value as TelemetryBatch;
	return (
		isCanonicalTimestamp(batch.sentAt) &&
		batch.events.every((event) => isCanonicalTimestamp(event.occurredAt))
	);
}
