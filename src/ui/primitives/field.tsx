/** Fields show focus on their own border: browsers match :focus-visible on them even after a click. */
const fieldFocus = 'outline-none focus-visible:border-foreground';

/** Shared look of text fields and selects. */
export const fieldClass = `${fieldFocus} min-h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-foreground`;

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="color"
      aria-label={label}
      title={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${fieldFocus} size-11 shrink-0 cursor-pointer rounded-md border border-input bg-card p-1`}
    />
  );
}
