import { AlertTriangle, CheckCircle2, Clock, EyeOff, HelpCircle, XCircle } from "lucide-react";
import type { SightingStatus } from "../types";

export function StatusBadge({ status }: { status: SightingStatus }) {
  switch (status) {
    case "verified":
      return (
        <span className="badge badge-ok">
          <CheckCircle2 size={12} />
          Verified
        </span>
      );
    case "corrected":
      return (
        <span className="badge badge-verifier">
          <CheckCircle2 size={12} />
          Corrected
        </span>
      );
    case "needs_id":
      return (
        <span className="badge badge-unknown">
          <HelpCircle size={12} />
          Unknown • Needs ID
        </span>
      );
    case "rejected":
      return (
        <span className="badge badge-danger">
          <XCircle size={12} />
          Rejected
        </span>
      );
    default:
      return (
        <span className="badge badge-pending">
          <Clock size={12} />
          Pending Review
        </span>
      );
  }
}

export function SensitiveBadge() {
  return (
    <span className="badge badge-danger" title="Exact coordinates hidden for species protection">
      <EyeOff size={12} />
      Location Hidden
    </span>
  );
}

export function CategoryBadge({ category }: { category: string }) {
  return <span className="badge badge-category">{category}</span>;
}

export function DemoWarningPill() {
  return (
    <span className="badge badge-demo">
      <AlertTriangle size={12} />
      DEMO / FAKE
    </span>
  );
}
