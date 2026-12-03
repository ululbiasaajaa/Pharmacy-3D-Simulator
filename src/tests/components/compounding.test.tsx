import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useGame } from '@/stores/gameStore';
import { useUi } from '@/stores/uiStore';
import { CompoundingPanel } from '@/components/panels/CompoundingPanel';
import { createCompoundingOrder, findRecipe } from '@/domain/compounding';
import { addBatch } from '../helpers';

const recipe = findRecipe('rcp-zno-salep')!;
const grindCheck = recipe.techniqueChecks!.find((c) => c.step === 'grind')!;

function openWorkbench() {
  useUi.getState().reset();
  useGame.getState().startNew({ mode: 'learning', playerName: 'Uji', pharmacyName: 'Uji', seed: 5, skipTutorial: true });
  useGame.getState().act((s) => {
    addBatch(s, 'zno', 100, 300);
    addBatch(s, 'vas-alb', 500, 300);
    createCompoundingOrder(s, 'rcp-zno-salep');
  });
  const orderId = useGame.getState().game!.compoundingOrders.at(-1)!.id;
  render(<CompoundingPanel />);
  fireEvent.click(screen.getByTestId(`start-${orderId}`));
}

const options = () => screen.getAllByTestId(new RegExp(`^technique-${grindCheck.id}-`));

beforeEach(() => {
  openWorkbench();
});

describe('Pertanyaan teknik di Meja Peracikan', () => {
  it('pertanyaan teknik muncul sebelum mini-game gerus', () => {
    fireEvent.click(screen.getByTestId('step-grind'));
    expect(screen.getByText(grindCheck.question)).toBeInTheDocument();
    expect(screen.queryByTestId('rhythm-Gerus')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: grindCheck.options[grindCheck.correct] }));
    expect(screen.getByText(/ZnO tidak larut dalam basis/)).toBeInTheDocument();
    expect(screen.getByTestId('rhythm-Gerus')).toBeInTheDocument();
  });

  it('opsi terkunci setelah dijawab', () => {
    fireEvent.click(screen.getByTestId('step-grind'));
    fireEvent.click(screen.getByRole('button', { name: grindCheck.options[1] }));
    for (const b of options()) expect(b).toBeDisabled();
  });

  it('Ulangi dari awal menghapus jawaban teknik', () => {
    fireEvent.click(screen.getByTestId('step-grind'));
    fireEvent.click(screen.getByRole('button', { name: grindCheck.options[grindCheck.correct] }));
    fireEvent.click(screen.getByRole('button', { name: /Ulangi dari awal/ }));
    fireEvent.click(screen.getByTestId('step-grind'));
    for (const b of options()) expect(b).not.toBeDisabled();
    expect(screen.queryByTestId('rhythm-Gerus')).toBeNull();
  });
});
