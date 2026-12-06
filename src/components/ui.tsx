import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: "bg-sage text-white hover:bg-sage/90 disabled:bg-sage/40",
    secondary: "border border-sage text-sage bg-white hover:bg-sage-soft disabled:opacity-50",
    quiet: "text-muted hover:text-ink hover:bg-card",
    danger: "border border-terra text-terra bg-white hover:bg-terra-soft",
  };
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${styles[variant]} ${className}`}
    />
  );
}

export function Card({ children, className = "", tint = "card" }: { children: ReactNode; className?: string; tint?: "card" | "white" | "sage" | "terra" | "gold" }) {
  const bg = { card: "bg-card", white: "bg-white", sage: "bg-sage-soft", terra: "bg-terra-soft", gold: "bg-gold-soft" }[tint];
  return <div className={`rounded-xl border border-line ${bg} p-5 ${className}`}>{children}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label>{label}</label>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {children}
    </div>
  );
}

export function SectionTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-3">
      <h3 className="text-xl">{children}</h3>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "Copied" : label}
    </Button>
  );
}

export function Working({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-white p-4 text-sm text-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-sage border-t-transparent" />
      {message}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-terra/40 bg-terra-soft p-4 text-sm" role="alert">
      <p className="font-semibold text-terra">Let's try that again</p>
      <p className="mt-1">{message}</p>
    </div>
  );
}

export function DraftTag() {
  return <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-semibold text-gold">Draft</span>;
}
