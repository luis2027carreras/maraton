// Small server-compatible form primitives.

export function Field({ label, name, hint, children }: {
  label: string; name: string; hint?: string; children: React.ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {hint && <p className="hint" id={`${name}-hint`}>{hint}</p>}
      {children}
    </div>
  );
}

export function Group({ legend, hint, children }: { legend: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend>{legend}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="choices">{children}</div>
    </fieldset>
  );
}

export function Choice({ type, name, value, label, checked, required }: {
  type: "checkbox" | "radio"; name: string; value: string | number; label: string; checked?: boolean; required?: boolean;
}) {
  return (
    <label className="choice">
      <input type={type} name={name} value={value} defaultChecked={checked} required={required && type === "radio"} />
      <span>{label}</span>
    </label>
  );
}
