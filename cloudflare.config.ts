import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "funscript-telemetry",
		compatibilityDate: "2026-11-23",
		entrypoint,
		access: {
			dev: {
				aud: "local-dashboard",
				// Optional: mock identity returned by `ctx.access.getIdentity()` in local dev
				// identity: { email: "developer@example.com" },
			},
		},
		env: {
			WORLD: bindings.text("World"),
			DB: bindings.d1({
				name: "funscript-telemetry-db",
				id: "a306ed1b-a437-4ee0-8901-7c15576be497"
			}),
			CF_ACCESS_AUD: bindings.secret(),
		},
	},
});
