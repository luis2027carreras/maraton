"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/action-state";

type Props = {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel?: string;
  children: React.ReactNode;
  labels?: Record<string, string>;
  danger?: boolean;
};

/** Form wrapper: pending state, error summary and success message, announced to screen readers. */
export function ActionForm({ action, submitLabel, pendingLabel = "Saving…", children, labels = {}, danger }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const items = state?.fieldErrors ? Object.entries(state.fieldErrors) : [];
  return (
    <form action={formAction}>
      {children}
      <div role="alert" aria-live="assertive">
        {state?.error && (
          <div className="notice error">
            <strong>{state.error}</strong>
            {items.length > 0 && (
              <ul>{items.map(([k, msg]) => <li key={k}>{labels[k] ? `${labels[k]}: ` : ""}{msg}</li>)}</ul>
            )}
          </div>
        )}
      </div>
      <div role="status" aria-live="polite">
        {state?.message && <div className="notice ok">{state.message}</div>}
      </div>
      <button className={`btn${danger ? " danger" : ""}`} type="submit" disabled={pending} aria-busy={pending}>
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}
