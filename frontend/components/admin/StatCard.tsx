import { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  icon: Icon,
  accent = "amber",
}: {
  label: string;
  value: string | number;
  icon: LucideIcon;
  accent?: "amber" | "teal";
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-xs uppercase tracking-wide text-ink-700/60">{label}</p>
          <p className="mt-1 font-display text-3xl font-semibold text-ink-950">{value}</p>
        </div>
        <div
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-md",
            accent === "amber" ? "bg-amber-500/10 text-amber-600" : "bg-teal-500/10 text-teal-600"
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}
