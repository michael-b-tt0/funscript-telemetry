export function hasDashboardAccess(
	access: ExecutionContext["access"],
	configuredAudience: string | undefined,
): boolean {
	const audience = configuredAudience?.trim();
	return Boolean(audience) && access?.aud === audience;
}
