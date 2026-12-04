import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act as rtlAct, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useGame } from '@/stores/gameStore';
import { useUi } from '@/stores/uiStore';
import { MainMenu } from '@/components/screens/MainMenu';
import { ServicePanel } from '@/components/panels/ServicePanel';
import { PosPanel } from '@/components/panels/PosPanel';
import { MissionsPanel } from '@/components/panels/MissionsPanel';
import { InventoryPanel } from '@/components/panels/InventoryPanel';
import { SettingsForm } from '@/components/screens/SettingsForm';
import { resetAiAvailability } from '@/services/ai/aiService';
import { openPharmacy } from '@/domain/simulation';
import { callNextPatient, spawnPatient } from '@/domain/patients';
import type { GameMode } from '@/domain/types';
import { receiveBatch } from '@/domain/inventory';
import { optionOrder } from '@/domain/optionOrder';
import { INFO_TOPICS } from '@/data/medicines';

function startGame() {
  useUi.getState().reset();
  useGame.getState().startNew({ mode: 'career', playerName: 'Uji', pharmacyName: 'Uji', seed: 5, skipTutorial: true });
  useGame.getState().act(openPharmacy);
  useGame.getState().act((s) => {
    const p = spawnPatient(s, { category: 'otc', complaintId: 'sakit-kepala', scripted: true })!;
    p.money = 500_000;
  });
}

beforeEach(() => {
  startGame();
});

describe('Menu utama', () => {
  it('menampilkan tombol utama yang berfungsi', () => {
    render(
      <MemoryRouter>
        <MainMenu />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('menu-new')).toBeEnabled();
    expect(screen.getByTestId('menu-load')).toBeEnabled();
    expect(screen.getByTestId('menu-settings')).toBeEnabled();
  });
});

describe('Alur pelayanan obat bebas lewat UI', () => {
  it('memanggil pasien, menambah produk, mengirim ke kasir, dan membayar', async () => {
    render(<ServicePanel />);
    fireEvent.click(screen.getByTestId('call-next'));
    expect(await screen.findByTestId('active-patient-name')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('product-search'), { target: { value: 'Parasetamol 500' } });
    fireEvent.click(screen.getByTestId('add-pct-500'));
    fireEvent.click(screen.getByTestId('send-checkout'));
    const patient = useGame.getState().game!.patients[0];
    expect(patient.status).toBe('checkout');

    const moneyBefore = useGame.getState().game!.money;
    render(<PosPanel />);
    const sale = await screen.findByTestId('pos-sale');
    expect(within(sale).getByTestId('pos-total')).toHaveTextContent('4.000');
    rtlAct(() => {
      fireEvent.click(within(sale).getByTestId('pos-complete'));
    });
    expect(useGame.getState().game!.money).toBe(moneyBefore + 4_000);
    expect(useGame.getState().game!.stats.salesCompleted).toBe(1);
  });

  it('klik ganda pada tombol bayar tidak memproses transaksi dua kali', async () => {
    useGame.getState().act((s) => {
      const p = s.patients[0];
      p.status = 'serving';
      s.activePatientId = p.id;
      s.queue = [];
    });
    render(<ServicePanel />);
    fireEvent.change(screen.getByTestId('product-search'), { target: { value: 'Parasetamol 500' } });
    fireEvent.click(screen.getByTestId('add-pct-500'));
    fireEvent.click(screen.getByTestId('send-checkout'));
    render(<PosPanel />);
    const btn = await screen.findByTestId('pos-complete');
    const before = useGame.getState().game!.money;
    rtlAct(() => {
      fireEvent.click(btn);
      fireEvent.click(btn);
    });
    expect(useGame.getState().game!.money).toBe(before + 4_000);
  });
});

/** Memulai permainan baru dengan satu pasien kasus swamedikasi yang langsung dilayani. */
function serveCase(complaintId: string, variantId: string, mode: GameMode = 'career') {
  useUi.getState().reset();
  useGame.getState().startNew({ mode, playerName: 'Uji', pharmacyName: 'Uji', seed: 5, skipTutorial: true });
  useGame.getState().act(openPharmacy);
  return useGame.getState().act((s) => {
    const p = spawnPatient(s, { category: 'otc', complaintId, variantId, scripted: true })!;
    p.money = 500_000;
    callNextPatient(s, p.id);
    return p.id;
  })!;
}

function patientById(id: string) {
  return useGame.getState().game!.patients.find((x) => x.id === id)!;
}

function addProduct(id: string, search: string) {
  fireEvent.change(screen.getByTestId('product-search'), { target: { value: search } });
  fireEvent.click(screen.getByTestId(`add-${id}`));
}

function checkRequiredPio() {
  const boxes = screen.getAllByTestId(/^pio-/);
  for (const b of boxes) if (b.getAttribute('data-required') === 'true') fireEvent.click(b);
  return boxes;
}

describe('Layar pelayanan obat bebas (kasus swamedikasi)', () => {
  it('anamnesis: jawaban pertanyaan tercatat di kartu pasien', () => {
    const id = serveCase('sakit-kepala', 'sakit-kepala-hamil');
    render(<ServicePanel />);
    const card = screen.getByTestId('patient-card');
    expect(within(card).queryByTestId('answer-hamil-menyusui')).toBeNull();
    fireEvent.click(screen.getByTestId('ask-hamil-menyusui'));
    expect(within(card).getByTestId('answer-hamil-menyusui')).toHaveTextContent(/hamil/);
    expect(patientById(id).asked).toEqual(['hamil-menyusui']);
  });

  it('beri obat: opsi konseling muncul setelah keranjang berisi, lalu pasien menuju kasir dan kasus tercatat', () => {
    const id = serveCase('sakit-kepala', 'sakit-kepala-hamil');
    render(<ServicePanel />);
    expect(screen.queryAllByTestId(/^pio-/)).toHaveLength(0);
    addProduct('pct-500', 'Parasetamol 500');
    const boxes = checkRequiredPio();
    expect(boxes.some((b) => b.getAttribute('data-testid')!.startsWith('pio-pct-500:'))).toBe(true);
    // Setiap pilihan konseling membawa penanda wajib (tidak tampil bagi pemain).
    for (const b of boxes) expect(['true', 'false']).toContain(b.getAttribute('data-required'));
    fireEvent.click(screen.getByTestId('send-checkout'));
    expect(patientById(id).status).toBe('checkout');
    const log = useGame.getState().game!.caseLog;
    expect(log).toHaveLength(1);
    expect(log[0].decision).toBe('beri');
    expect(log[0].evaluation.pioTerlewat).toEqual([]);
  });

  it('Mode Karier: tidak ada umpan balik penilaian saat kasus selesai', () => {
    serveCase('sakit-kepala', 'sakit-kepala-dewasa', 'career');
    render(<ServicePanel />);
    fireEvent.click(screen.getByTestId('ask-tanda-bahaya'));
    addProduct('pct-500', 'Parasetamol 500');
    checkRequiredPio();
    fireEvent.click(screen.getByTestId('send-checkout'));
    expect(useGame.getState().game!.caseLog).toHaveLength(1);
    expect(screen.queryByTestId('case-feedback')).toBeNull();
    expect(screen.queryByText(/Tanyakan dulu/)).toBeNull();
  });

  it('Mode Pembelajaran: pengingat netral tampil dan umpan balik langsung memuat predikat', () => {
    serveCase('sakit-kepala', 'sakit-kepala-dewasa', 'learning');
    render(<ServicePanel />);
    expect(screen.getByText('Tanyakan dulu: untuk siapa, kondisi khusus, obat lain')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('ask-tanda-bahaya'));
    addProduct('pct-500', 'Parasetamol 500');
    checkRequiredPio();
    fireEvent.click(screen.getByTestId('send-checkout'));
    const feedback = screen.getByTestId('case-feedback');
    expect(feedback).toHaveTextContent(/Tepat/);
    const rec = useGame.getState().game!.caseLog[0];
    expect(feedback).toHaveTextContent(rec.evaluation.penjelasan);
  });

  it('Mode Pembelajaran: umpan balik bertahan saat panel ditutup lalu dibuka lagi', () => {
    serveCase('sakit-kepala', 'sakit-kepala-dewasa', 'learning');
    const first = render(<ServicePanel />);
    fireEvent.click(screen.getByTestId('ask-tanda-bahaya'));
    addProduct('pct-500', 'Parasetamol 500');
    checkRequiredPio();
    fireEvent.click(screen.getByTestId('send-checkout'));
    expect(screen.getByTestId('case-feedback')).toHaveTextContent(/Tepat/);
    first.unmount();
    render(<ServicePanel />);
    expect(screen.getByTestId('case-feedback')).toHaveTextContent(/Tepat/);
  });

  it('varian rujuk: memilih rujuk lalu konfirmasi membuat pasien pulang', () => {
    const id = serveCase('sakit-kepala', 'sakit-kepala-hipertensi-hebat');
    render(<ServicePanel />);
    expect(screen.queryByTestId('decision-tolak')).toBeNull();
    fireEvent.click(screen.getByTestId('decision-rujuk'));
    expect(screen.queryByTestId('send-checkout')).toBeNull();
    fireEvent.click(screen.getByTestId('confirm-decision'));
    expect(patientById(id).status).toBe('done');
    expect(useGame.getState().game!.caseLog[0].decision).toBe('rujuk');
  });

  it('Mode Pembelajaran: "stok kosong" pada kasus rujuk dinilai seperti keputusan lain', () => {
    const id = serveCase('sakit-kepala', 'sakit-kepala-hipertensi-hebat', 'learning');
    render(<ServicePanel />);
    fireEvent.click(screen.getByTestId('decision-beri'));
    fireEvent.click(screen.getByTestId('decline-otc'));
    expect(screen.getByText('Pasien dipersilakan pergi.')).toBeInTheDocument();
    expect(screen.queryByText(/tidak bergantung pada ketersediaan/)).toBeNull();
    expect(patientById(id).status).toBe('done');
    expect(useGame.getState().game!.caseLog).toHaveLength(1);
    expect(screen.getByTestId('case-feedback')).toHaveTextContent(/seharusnya: Rujuk ke dokter/);
  });

  it('kasus permintaan menyediakan pilihan tolak', () => {
    const id = serveCase('minta-amoksisilin', 'minta-amoksisilin-tenggorokan');
    render(<ServicePanel />);
    fireEvent.click(screen.getByTestId('decision-tolak'));
    checkRequiredPio();
    fireEvent.click(screen.getByTestId('confirm-decision'));
    expect(patientById(id).status).toBe('done');
    expect(useGame.getState().game!.caseLog[0].evaluation.keputusan.benar).toBe(true);
  });

  it('obat keras dapat ditambahkan (tidak dinonaktifkan); pelanggaran diperingatkan setelah dikirim', () => {
    const id = serveCase('minta-amoksisilin', 'minta-amoksisilin-tenggorokan');
    render(<ServicePanel />);
    fireEvent.change(screen.getByTestId('product-search'), { target: { value: 'Amoksisilin' } });
    const add = screen.getByTestId('add-amox-500');
    expect(add).toBeEnabled();
    expect(screen.queryByText(/perlu resep/)).toBeNull();
    fireEvent.click(add);
    fireEvent.click(screen.getByTestId('send-checkout'));
    expect(patientById(id).status).toBe('checkout');
    const notes = useGame.getState().game!.notifications;
    expect(notes.some((n) => n.level === 'warning' && /Pelanggaran aturan golongan/.test(n.message))).toBe(true);
  });

  it('status antarmuka tidak terbawa ke pasien berikutnya', () => {
    const first = serveCase('sakit-kepala', 'sakit-kepala-hipertensi-hebat');
    useGame.getState().act((s) => {
      const p = spawnPatient(s, { category: 'otc', complaintId: 'sakit-kepala', variantId: 'sakit-kepala-dewasa', scripted: true })!;
      p.money = 500_000;
    });
    render(<ServicePanel />);
    fireEvent.click(screen.getByTestId('decision-rujuk'));
    fireEvent.click(screen.getByTestId('confirm-decision'));
    expect(patientById(first).status).toBe('done');
    fireEvent.click(screen.getByTestId('next-patient'));
    // Pasien baru: belum ada keputusan terpilih, sehingga tombol konfirmasi rujukan tidak tampil.
    expect(screen.getByTestId('decision-rujuk')).not.toBeChecked();
    expect(screen.queryByTestId('confirm-decision')).toBeNull();
  });

  it('pembelian biasa tidak menampilkan pilihan keputusan kasus', () => {
    useGame.getState().act((s) => {
      const p = spawnPatient(s, { category: 'otc', requestedItems: [{ medicineId: 'vitc-500', qty: 1 }], scripted: true })!;
      p.money = 500_000;
      s.queue = [p.id];
      s.patients = s.patients.filter((x) => x.id === p.id);
      callNextPatient(s, p.id);
    });
    render(<ServicePanel />);
    expect(screen.queryByTestId(/^decision-/)).toBeNull();
    addProduct('vitc-500', 'Vitamin C');
    fireEvent.click(screen.getByTestId('send-checkout'));
    expect(useGame.getState().game!.patients[0].status).toBe('checkout');
  });

  it('buku referensi dapat dibuka dari panel pelayanan tanpa menutup kasus', () => {
    serveCase('sakit-kepala', 'sakit-kepala-dewasa');
    render(<ServicePanel />);
    fireEvent.click(screen.getByTestId('toggle-reference'));
    expect(screen.getByTestId('service-reference')).toBeInTheDocument();
    expect(screen.getByTestId('ref-search')).toBeInTheDocument();
    expect(screen.getByTestId('patient-card')).toBeInTheDocument();
  });
});

describe('Kuis informasi', () => {
  it('opsi tampil teracak sesuai optionOrder dan jawaban benar dinilai benar', async () => {
    const id = useGame.getState().act((s) => {
      const p = spawnPatient(s, { category: 'info', scripted: true })!;
      callNextPatient(s, p.id);
      return p.id;
    })!;
    render(<ServicePanel />);
    const p = useGame.getState().game!.patients.find((x) => x.id === id)!;
    const topic = INFO_TOPICS.find((t) => t.id === p.infoTopicId)!;
    const shown = screen.getAllByTestId(/^info-option-/).map((b) => b.textContent);
    expect(shown).toEqual(optionOrder(p.id + topic.id, topic.options.length).map((i) => topic.options[i]));
    fireEvent.click(screen.getByRole('button', { name: topic.options[topic.correct] }));
    expect(await screen.findByText(/Tepat\./)).toBeInTheDocument();
  });
});

describe('Misi', () => {
  it('menampilkan misi dan mengklaim hadiah yang selesai', () => {
    useGame.getState().act((s) => {
      s.stats.patientsServed = 1;
    });
    render(<MissionsPanel />);
    const before = useGame.getState().game!.money;
    fireEvent.click(screen.getByTestId('claim-m-first-serve'));
    expect(useGame.getState().game!.money).toBe(before + 100_000);
  });
});

describe('Pengaturan AI', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetAiAvailability();
  });

  it('toggle AI nonaktif dan ditandai tidak tersedia bila proxy tidak ada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }));
    render(<SettingsForm />);
    expect(await screen.findByText(/Tidak tersedia: proxy AI tidak ditemukan/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Fitur AI' })).toBeDisabled();
  });

  it('toggle AI dapat dipakai bila proxy terhubung', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) }));
    render(<SettingsForm />);
    expect(await screen.findByText(/Proxy AI terhubung/)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Fitur AI' })).toBeEnabled();
  });
});

describe('Inventaris', () => {
  it('memusnahkan batch kedaluwarsa dari UI', () => {
    useGame.getState().act((s) => {
      receiveBatch(s, { medicineId: 'pct-500', qty: 3, expiryDay: 0, unitCost: 2500, location: 'shelf', batchNo: 'LOT-EXP', skipCapacity: true });
    });
    render(<InventoryPanel manage location="shelf" />);
    fireEvent.click(screen.getByText('Parasetamol 500 mg'));
    fireEvent.click(screen.getByTestId('dispose-LOT-EXP'));
    expect(useGame.getState().game!.stats.expiredDisposed).toBe(1);
  });
});
