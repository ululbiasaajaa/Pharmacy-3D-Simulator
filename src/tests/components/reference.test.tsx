import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ReferenceBook } from '@/components/panels/ReferencePanel';
import { ReferencePanel } from '@/components/panels/ReferencePanel';
import { CatalogPanel } from '@/components/panels/CatalogPanel';
import { useUi } from '@/stores/uiStore';
import { useGame } from '@/stores/gameStore';

describe('Buku referensi', () => {
  it('menampilkan monografi parasetamol beserta lencana draf', () => {
    render(<ReferenceBook />);
    fireEvent.click(screen.getByTestId('ref-med-pct-500'));
    const content = screen.getByTestId('ref-content');
    expect(content).toHaveTextContent('Parasetamol');
    expect(content).toHaveTextContent(/draf/i);
  });

  it('pencarian menyaring daftar obat', () => {
    render(<ReferenceBook />);
    fireEvent.change(screen.getByTestId('ref-search'), { target: { value: 'ibu' } });
    expect(screen.getByTestId('ref-med-ibu-200')).toBeInTheDocument();
    expect(screen.queryByTestId('ref-med-pct-500')).not.toBeInTheDocument();
  });

  it('halaman panduan golongan memuat obat bebas terbatas', () => {
    render(<ReferenceBook />);
    fireEvent.click(screen.getByTestId('ref-page-golongan'));
    expect(screen.getByTestId('ref-content')).toHaveTextContent('Obat bebas terbatas');
  });

  it('filter golongan menyembunyikan golongan lain', () => {
    render(<ReferenceBook />);
    fireEvent.change(screen.getByTestId('ref-golongan'), { target: { value: 'keras' } });
    expect(screen.getByTestId('ref-med-amox-500')).toBeInTheDocument();
    expect(screen.queryByTestId('ref-med-pct-500')).not.toBeInTheDocument();
  });

  it('membuka langsung obat dari initialMedicineId', () => {
    render(<ReferenceBook initialMedicineId="ibu-200" />);
    expect(screen.getByTestId('ref-content')).toHaveTextContent('Ibuprofen');
  });
});

describe('Panel referensi & tautan katalog', () => {
  beforeEach(() => {
    useUi.getState().reset();
    useGame.getState().startNew({ mode: 'career', playerName: 'Uji', pharmacyName: 'Uji', seed: 5, skipTutorial: true });
  });

  it('ReferencePanel dibungkus modal panel-reference', () => {
    render(<ReferencePanel medicineId="pct-500" />);
    expect(within(screen.getByTestId('panel-reference')).getByTestId('ref-content')).toHaveTextContent('Parasetamol');
  });

  it('katalog menautkan ke buku referensi', () => {
    render(<CatalogPanel />);
    fireEvent.click(screen.getByText('Parasetamol 500 mg'));
    fireEvent.click(screen.getByTestId('catalog-open-reference'));
    expect(useUi.getState().panel).toBe('reference');
    expect(useUi.getState().args.medicineId).toBe('pct-500');
  });
});
