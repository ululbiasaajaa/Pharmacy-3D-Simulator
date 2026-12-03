import { Button, Callout } from '@/components/ui/primitives';
import { optionOrder } from '@/domain/optionOrder';
import type { TechniqueCheck } from '@/domain/types';

/**
 * Pertanyaan teknik farmasi sebelum langkah racik (gerus/campur/bagi).
 * Opsi diacak per pesanan, dikunci setelah dijawab, lalu penjelasan langsung tampil.
 */
export function TechniqueQuestion({
  check,
  seed,
  answer,
  onAnswer,
}: {
  check: TechniqueCheck;
  seed: string;
  answer: number | undefined;
  onAnswer: (orig: number) => void;
}) {
  const answered = answer !== undefined;
  const correct = answer === check.correct;
  return (
    <div className="space-y-2 rounded-xl border border-ink-600 p-3">
      <div className="text-muted text-xs font-semibold uppercase">Pertanyaan teknik</div>
      <p className="text-sm font-medium">{check.question}</p>
      <div className="flex flex-col gap-2">
        {optionOrder(seed, check.options.length).map((orig, pos) => (
          <Button
            key={orig}
            className="justify-start text-left"
            variant={answered && orig === answer ? (correct ? 'success' : 'danger') : 'secondary'}
            disabled={answered}
            onClick={() => onAnswer(orig)}
            data-testid={`technique-${check.id}-${pos}`}
          >
            {check.options[orig]}
          </Button>
        ))}
      </div>
      {answered && (
        <Callout tone={correct ? 'success' : 'error'}>
          {correct ? 'Tepat.' : 'Kurang tepat.'} {check.explanation}
        </Callout>
      )}
    </div>
  );
}
