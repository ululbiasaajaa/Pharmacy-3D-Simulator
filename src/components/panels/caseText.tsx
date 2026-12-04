import { violationText } from "@/domain/golongan";
import { OTC_DECISION_LABELS } from "@/domain/otcCases";
import { ANAMNESIS_QUESTIONS, type OtcComplaint } from "@/data/otcCases";
import { monographOf } from "@/data/monographs";
import type {
  AnamnesisQuestionId,
  CaseEvaluation,
  CasePredikat,
  GameState,
} from "@/domain/types";

/** Teks bersama untuk umpan balik kasus (langsung di Mode Pembelajaran dan evaluasi akhir hari). */

export const PREDIKAT_TONE: Record<CasePredikat, "success" | "warn" | "error"> =
  {
    tepat: "success",
    "kurang-tepat": "warn",
    "tidak-tepat": "error",
    berbahaya: "error",
  };

/** Nada lencana (Badge) turunan dari nada predikat, agar hanya ada satu pemetaan predikat → warna. */
export const BADGE_TONE = {
  success: "green",
  warn: "amber",
  error: "red",
} as const;

export function predikatBadgeTone(p: CasePredikat) {
  return BADGE_TONE[PREDIKAT_TONE[p]];
}

export function questionLabel(
  id: AnamnesisQuestionId,
  complaint?: OtcComplaint,
) {
  if (id === "tanda-bahaya" && complaint) return complaint.tandaBahaya;
  return ANAMNESIS_QUESTIONS.find((q) => q.id === id)?.label ?? id;
}

/** Teks poin informasi: monografi (`<medId>:<slug>`) atau saran/pengecoh keluhan. */
export function pioText(id: string, complaint?: OtcComplaint) {
  const fromComplaint = [
    ...(complaint?.saran ?? []),
    ...(complaint?.pioPengecoh ?? []),
  ].find((x) => x.id === id);
  if (fromComplaint) return fromComplaint.teks;
  const medId = id.split(":")[0];
  return monographOf(medId)?.pio.find((x) => x.id === id)?.teks ?? id;
}

/** Rincian evaluasi: daftar temuan, penjelasan, dan rujukan. */
export function EvaluationDetails({
  evaluation: e,
  complaint,
  game,
  plain,
}: {
  evaluation: CaseEvaluation;
  complaint?: OtcComplaint;
  game: GameState;
  plain?: boolean;
}) {
  const medName = (id: string) =>
    game.medicines.find((m) => m.id === id)?.name ?? id;
  return (
    <>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
        {!plain && (
          <li>
            Keputusan: {OTC_DECISION_LABELS[e.keputusan.dipilih]}
            {e.keputusan.benar
              ? " — sudah tepat."
              : ` — seharusnya: ${OTC_DECISION_LABELS[e.keputusan.seharusnya]}.`}
          </li>
        )}
        {e.terlewat.length > 0 && (
          <li>
            Pertanyaan penting yang terlewat:{" "}
            {e.terlewat.map((q) => questionLabel(q, complaint)).join("; ")}
          </li>
        )}
        {e.obatTidakTepat.map((o) => (
          <li key={o.medicineId}>
            {o.berbahaya ? "Berbahaya" : "Kurang tepat"}:{" "}
            {medName(o.medicineId)} — {o.alasan}
          </li>
        ))}
        {e.obatKurang.length > 0 && (
          <li>
            Produk yang seharusnya diberikan:{" "}
            {e.obatKurang.map((g) => g.map(medName).join(" atau ")).join("; ")}
          </li>
        )}
        {e.pelanggaran.map((v, i) => {
          const med = game.medicines.find((m) => m.id === v.medicineId);
          return (
            <li key={`${v.medicineId}-${i}`}>
              Pelanggaran aturan golongan:{" "}
              {med ? violationText(v, med) : v.medicineId}
            </li>
          );
        })}
        {e.pioTerlewat.length > 0 && (
          <li>
            Informasi yang belum disampaikan:{" "}
            {e.pioTerlewat.map((id) => pioText(id, complaint)).join(" · ")}
          </li>
        )}
        {e.pioKeliru.length > 0 && (
          <li>
            Informasi keliru yang disampaikan:{" "}
            {e.pioKeliru.map((id) => pioText(id, complaint)).join(" · ")}
          </li>
        )}
      </ul>
      {e.penjelasan && <p className="mt-2 text-xs">{e.penjelasan}</p>}
      {e.rujukan && (
        <p className="mt-1 text-[11px] opacity-80">Rujukan: {e.rujukan}</p>
      )}
    </>
  );
}
