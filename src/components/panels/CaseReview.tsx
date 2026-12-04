import { Badge, Button, Callout, Empty } from "@/components/ui/primitives";
import { useUi } from "@/stores/uiStore";
import { useGameState } from "./shared";
import { EvaluationDetails, PREDIKAT_TONE } from "./caseText";
import {
  CASE_PREDIKAT_LABELS,
  findCase,
  OTC_DECISION_LABELS,
} from "@/domain/otcCases";
import { ANAMNESIS_SHORT } from "@/data/otcCases";
import type {
  AnamnesisQuestionId,
  CasePredikat,
  CaseRecord,
} from "@/domain/types";

const PREDIKAT_ORDER: CasePredikat[] = [
  "tepat",
  "kurang-tepat",
  "tidak-tepat",
  "berbahaya",
];

/** Obat yang relevan untuk dibuka di buku referensi: yang diberikan, tidak tepat, atau seharusnya diberikan, dan sumber poin informasi. */
function referencedMedicines(r: CaseRecord): string[] {
  const e = r.evaluation;
  const ids = [
    ...r.items.map((i) => i.medicineId),
    ...e.obatTidakTepat.map((o) => o.medicineId),
    ...e.obatKurang.map((g) => g[0]),
    ...[...e.pioTerlewat, ...e.pioKeliru]
      .filter((id) => id.includes(":"))
      .map((id) => id.split(":")[0]),
  ];
  return [...new Set(ids.filter(Boolean))];
}

function patterns(records: CaseRecord[]): string[] {
  const count = new Map<AnamnesisQuestionId, number>();
  for (const r of records)
    for (const q of r.evaluation.terlewat)
      count.set(q, (count.get(q) ?? 0) + 1);
  return [...count.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([q, n]) => `${n}× tidak menanyakan ${ANAMNESIS_SHORT[q]}`);
}

function Summary({ records }: { records: CaseRecord[] }) {
  const pola = patterns(records);
  return (
    <div
      className="space-y-2 rounded-xl border border-ink-600 bg-ink-850 p-3 text-sm"
      data-testid="case-summary"
    >
      <div className="text-muted text-xs font-semibold uppercase">
        Ringkasan pelayanan hari ini
      </div>
      <div className="flex flex-wrap gap-2">
        {PREDIKAT_ORDER.map((p) => {
          const n = records.filter((r) => r.evaluation.predikat === p).length;
          return (
            <Badge
              key={p}
              tone={
                n === 0
                  ? "slate"
                  : p === "tepat"
                    ? "green"
                    : p === "kurang-tepat"
                      ? "amber"
                      : "red"
              }
            >
              {CASE_PREDIKAT_LABELS[p]}: {n}
            </Badge>
          );
        })}
      </div>
      {pola.length > 0 ? (
        <div>
          <div className="mb-0.5 text-xs font-semibold">
            Pola yang perlu diperhatikan
          </div>
          <ul className="list-disc pl-5 text-xs">
            {pola.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="text-muted mt-1 text-xs">
            Menanyakan hal-hal ini sebelum memberi obat membantu menghindari
            obat yang tidak cocok untuk pasien.
          </p>
        </div>
      ) : (
        <p className="text-muted text-xs">
          Belum ada pola kesalahan berulang. Pertahankan kebiasaan anamnesis
          yang baik.
        </p>
      )}
    </div>
  );
}

function CaseCard({ r }: { r: CaseRecord }) {
  const game = useGameState();
  const openPanel = useUi((s) => s.openPanel);
  const kasus =
    r.complaintId && r.variantId
      ? findCase(r.complaintId, r.variantId)
      : undefined;
  const e = r.evaluation;
  const medName = (id: string) =>
    game.medicines.find((m) => m.id === id)?.name ?? id;
  return (
    <article
      className="space-y-2 rounded-xl border border-ink-600 bg-ink-850 p-3"
      data-testid={`case-card-${r.id}`}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-sm font-semibold">
          {r.patientName}, {r.age} th
          <span className="text-muted font-normal">
            {" "}
            · {kasus ? kasus.complaint.label : "Pembelian biasa"}
          </span>
        </div>
        <Badge
          tone={
            e.predikat === "tepat"
              ? "green"
              : e.predikat === "kurang-tepat"
                ? "amber"
                : "red"
          }
        >
          {CASE_PREDIKAT_LABELS[e.predikat]}
        </Badge>
      </header>
      <div className="text-muted text-xs">
        Dilayani: {r.handledBy === "player" ? "kamu" : r.handledByName}
      </div>
      {kasus && (
        <div className="text-xs">
          Yang kamu lakukan: <strong>{OTC_DECISION_LABELS[r.decision]}</strong>
          {r.items.length > 0 && (
            <>
              {" "}
              (
              {r.items
                .map((i) => `${medName(i.medicineId)} ×${i.qty}`)
                .join(", ")}
              )
            </>
          )}
          {" · "}Yang seharusnya:{" "}
          <strong>{OTC_DECISION_LABELS[e.keputusan.seharusnya]}</strong>
        </div>
      )}
      <Callout
        tone={PREDIKAT_TONE[e.predikat]}
        title={kasus ? `Nilai ${e.score}` : "Pelanggaran aturan golongan"}
      >
        <EvaluationDetails
          evaluation={e}
          complaint={kasus?.complaint}
          game={game}
          plain={!kasus}
        />
      </Callout>
      <div className="flex flex-wrap gap-1.5">
        {referencedMedicines(r).map((id) => (
          <Button
            key={id}
            size="sm"
            variant="ghost"
            data-testid={`case-ref-${id}`}
            onClick={() => openPanel("reference", { medicineId: id })}
          >
            Buka referensi: {medName(id)}
          </Button>
        ))}
      </div>
    </article>
  );
}

/** Evaluasi akhir hari: ringkasan, pola berulang, dan pembahasan tiap kasus. */
export function CaseReview({ records }: { records: CaseRecord[] }) {
  if (records.length === 0)
    return <Empty>Belum ada kasus swamedikasi hari ini.</Empty>;
  return (
    <div className="space-y-3" data-testid="case-review">
      <Summary records={records} />
      {records.map((r) => (
        <CaseCard key={r.id} r={r} />
      ))}
    </div>
  );
}
