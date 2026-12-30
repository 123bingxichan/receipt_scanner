export function runtimeDatabaseUrl(raw: string | undefined, options?: { serverless?: boolean }): string | undefined;
export function migrationDatabaseUrl(raw: string | undefined, direct?: string): string | undefined;
export function supabaseUrlFrom(raw: string | undefined): string | null;
export function databaseUrlProblem(raw: string | undefined, options?: { serverless?: boolean }): string | null;
