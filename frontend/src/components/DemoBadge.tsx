export function DemoBadge({ label = "DEMO / FAKE" }: { label?: string }) {
  return (
    <span className="badge badge-demo" title="Seeded fake demonstration data">
      {label}
    </span>
  );
}
