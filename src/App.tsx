import { useCallback, useEffect, useState } from "react";
import { getJson, postJson } from "./lib/api";
import { Button } from "./components/ui";
import Workspace from "./Workspace";
import { fw, setFramework } from "./lib/framework";

export default function App() {
  const [access, setAccess] = useState<boolean | null>(null);
  const [aiConfigured, setAiConfigured] = useState(true);

  const checkAccess = useCallback(() => {
    getJson<{ access: boolean; aiConfigured: boolean; framework?: string }>("/api/access")
      .then(r => { setFramework(r.framework); setAccess(r.access); setAiConfigured(r.aiConfigured); })
      .catch(() => setAccess(false));
  }, []);

  useEffect(() => {
    checkAccess();
    window.addEventListener("access-changed", checkAccess);
    return () => window.removeEventListener("access-changed", checkAccess);
  }, [checkAccess]);

  if (access === null) return null;
  if (!access) return <AccessGate onDone={checkAccess} />;
  return (
    <Workspace
      aiConfigured={aiConfigured}
      onSignOut={() => postJson("/api/access/sign-out", {}).finally(checkAccess)}
    />
  );
}

function AccessGate({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-md rounded-xl border border-line bg-white p-6 shadow-sm">
        <h1 className="font-serif text-2xl text-sage">{fw().appName}</h1>
        <p className="mt-2 text-sm text-muted">Enter the access code you were given.</p>
        <form
          className="mt-5 flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await postJson("/api/access", { code });
              onDone();
            } catch (err) {
              setError(err instanceof Error ? err.message : "That code didn't work.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <input aria-label="Access code" value={code} onChange={e => setCode(e.target.value)} autoFocus />
          <Button type="submit" disabled={busy || !code.trim()}>{busy ? "Checking..." : "Continue"}</Button>
          {error && <p className="text-sm text-terra">{error}</p>}
        </form>
      </div>
    </div>
  );
}
