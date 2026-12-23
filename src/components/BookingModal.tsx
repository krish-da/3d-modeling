import { useState, type FormEvent } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import type { FloorSpec } from '../types/project';

interface BookingModalProps {
  open: boolean;
  floors: FloorSpec[];
  selectedFloorNumber: number | null;
  onClose: () => void;
}

export function BookingModal({
  open,
  floors,
  selectedFloorNumber,
  onClose,
}: BookingModalProps) {
  const defaultFloor = selectedFloorNumber ?? floors[floors.length - 1]?.floorNumber ?? 27;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [floorChoice, setFloorChoice] = useState(String(defaultFloor));
  const [visitDate, setVisitDate] = useState('2026-12-26');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError('Please enter your name, email, and phone number to confirm.');
      return;
    }
    setError(null);
    setSubmitted(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#12141a] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="booking-modal-title" className="font-display text-2xl font-semibold text-[#f4f1ea]">
              Book a Private Viewing
            </h2>
            <p className="mt-0.5 text-xs text-[#a6a197]">
              La Marque by Lilamani · Opp. Hira Rupa Hall, Iscon–Ambli BRTS Road
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              onClose();
            }}
            aria-label="Close booking dialog"
            className="rounded-lg p-1.5 text-[#a6a197] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-6 rounded-xl border border-[#c8a875]/40 bg-[#181b22] p-5 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[#8fd1a6]" />
            <h3 className="mt-3 font-display text-xl font-semibold text-[#f4f1ea]">
              Viewing Request Confirmed
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#b8b4aa]">
              Thank you, {name}. Our private concierge will contact you at {phone} regarding Floor{' '}
              {floorChoice} for your {visitDate} appointment at La Marque.
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                onClose();
              }}
              className="mt-5 w-full rounded-lg bg-[#c8a875] py-2.5 text-xs font-semibold text-[#0d0e11] hover:bg-[#d9ba84] cursor-pointer"
            >
              Return to 3D Explorer
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            {error && (
              <div className="rounded-lg border border-red-400/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="bk-name" className="block text-xs font-medium text-[#d4cfc4]">
                Full Name
              </label>
              <input
                id="bk-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Patel"
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#1a1d24] px-3 py-2 text-sm text-[#f4f1ea] outline-none focus:border-[#c8a875]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="bk-email" className="block text-xs font-medium text-[#d4cfc4]">
                  Email Address
                </label>
                <input
                  id="bk-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#1a1d24] px-3 py-2 text-sm text-[#f4f1ea] outline-none focus:border-[#c8a875]"
                />
              </div>
              <div>
                <label htmlFor="bk-phone" className="block text-xs font-medium text-[#d4cfc4]">
                  Mobile Number
                </label>
                <input
                  id="bk-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98250 00000"
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#1a1d24] px-3 py-2 text-sm text-[#f4f1ea] outline-none focus:border-[#c8a875]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="bk-floor" className="block text-xs font-medium text-[#d4cfc4]">
                  Residence Floor
                </label>
                <select
                  id="bk-floor"
                  value={floorChoice}
                  onChange={(e) => setFloorChoice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#1a1d24] px-3 py-2 text-sm text-[#f4f1ea] outline-none focus:border-[#c8a875]"
                >
                  {floors
                    .slice()
                    .reverse()
                    .map((f) => (
                      <option key={f.floorNumber} value={f.floorNumber}>
                        Floor {f.floorNumber} ({f.category})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="bk-date" className="block text-xs font-medium text-[#d4cfc4]">
                  Preferred Date
                </label>
                <input
                  id="bk-date"
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#1a1d24] px-3 py-2 text-sm text-[#f4f1ea] outline-none focus:border-[#c8a875]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-[#b8b4aa] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#c8a875] px-5 py-2 text-xs font-semibold text-[#0d0e11] hover:bg-[#d9ba84] cursor-pointer"
              >
                Confirm Viewing
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
