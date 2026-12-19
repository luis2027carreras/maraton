export type ActionState =
  | { error?: string; fieldErrors?: Record<string, string>; message?: string }
  | undefined;
