import type { TableView } from "@/lib/tables/store";

/**
 * The table seen from above: a chair for each person, empty, taken, or filled
 * once they have spoken. While the piece plays, whoever is heard lights up.
 */
export function RoundTable({
  table,
  speaking = null,
  children,
  label,
}: {
  table: Pick<TableView, "seats" | "people" | "status">;
  speaking?: number | null;
  children?: React.ReactNode;
  label: string;
}) {
  const last = Math.max(...table.people.map((person) => person.number), 0);
  const chairs = Array.from(
    { length: table.status === "done" ? table.people.length : Math.max(table.seats, last) },
    (_, n) =>
      table.status === "done"
        ? table.people[n]
        : table.people.find((person) => person.number === n + 1),
  );
  return (
    <div
      className="relative mx-auto my-6 aspect-square w-full max-w-72"
      role="group"
      aria-label={label}
    >
      <div className="absolute inset-[19%] grid place-items-center rounded-full border border-default bg-surface-raised p-4 text-center">
        {children}
      </div>
      {chairs.map((person, n) => {
        const angle = (2 * Math.PI * n) / chairs.length - Math.PI / 2;
        const active = person !== undefined && person.number === speaking;
        const look = !person
          ? "border-dashed border-default text-fg-muted"
          : active
            ? "border-fg-primary bg-fg-primary text-surface-page scale-125"
            : person.spoke
              ? "border-fg-primary bg-surface-overlay text-fg-primary"
              : "border-default bg-surface-base text-fg-secondary";
        return (
          <div
            key={n}
            className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
            // Where a chair stands depends on how many there are.
            style={{
              left: `${50 + 41 * Math.cos(angle)}%`,
              top: `${50 + 41 * Math.sin(angle)}%`,
            }}
          >
            <span
              className={`grid size-11 place-items-center rounded-full border text-base font-medium transition-[transform,background-color,color] duration-300 motion-reduce:transition-none ${look}`}
              aria-hidden="true"
            >
              {person ? [...person.name][0]?.toUpperCase() : ""}
            </span>
            <span
              className={`absolute left-1/2 w-24 -translate-x-1/2 truncate text-center text-sm ${Math.sin(angle) < -0.5 ? "bottom-full mb-1.5" : "top-full mt-1.5"} ${active ? "font-medium text-fg-primary" : "text-fg-secondary"}`}
            >
              {person?.name ?? "\u00a0"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
