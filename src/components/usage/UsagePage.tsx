import { UsageSection } from "@/components/UsageSection";

/** The real Usage screen: every run, the bots it brought in, and each step they took, from this server's own
 * /api/usage and /api/usage/traces. It replaces the old fixture page; nothing here is invented. */
export function UsagePage() {
  return (
    <div className="h-full overflow-y-auto bg-app text-ink">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-6 py-6">
        <h1 className="text-xl font-semibold tracking-tight">Usage</h1>
        <UsageSection />
      </div>
    </div>
  );
}