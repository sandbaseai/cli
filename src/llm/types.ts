export type Env = NodeJS.ProcessEnv;
export interface FilePlan {
  path: string;
  // Return the desired complete text. Throw on unsupported formats or unsafe edits.
  apply(before: string | undefined, current?: string): string;
  // Called only for concurrently modified files. Reject edits to owned fields.
  revert(original: string | undefined, applied: string, current: string): string | undefined;
}
export interface Target {
  id: string;
  name: string;
  command: string;
  protocol: "chat" | "responses" | "messages" | "gemini";
  paths(env: Env): string[];
  plan(model: string, makeDefault: boolean, env: Env): FilePlan[];
  // Extra environment and arguments for a one-session launch, without modifying the original files.
  launch?(model: string, env: Env): { args: string[]; env: Env };
  // Explain special requirements or limitations before the user confirms changes.
  note?: string;
  defaultOnly?: boolean;
  isolatedLaunch?: boolean;
}
export const BASE = "https://api.sandbase.ai";
