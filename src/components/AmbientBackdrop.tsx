/**
 * Ultra-lightweight misty porcelain sage backdrop using pure CSS radial gradients.
 * Zero GPU blur filters or continuous repaints.
 */
export function AmbientBackdrop() {
  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
      style={{
        backgroundColor: '#edf4f1',
        backgroundImage: [
          'radial-gradient(62% 58% at 12% 6%, rgba(214, 234, 226, 0.85) 0%, rgba(214, 234, 226, 0) 68%)',
          'radial-gradient(54% 52% at 90% 14%, rgba(226, 240, 235, 0.9) 0%, rgba(226, 240, 235, 0) 66%)',
          'radial-gradient(60% 56% at 50% 98%, rgba(203, 228, 219, 0.72) 0%, rgba(203, 228, 219, 0) 70%)',
          'radial-gradient(44% 40% at 72% 64%, rgba(255, 255, 255, 0.82) 0%, rgba(255, 255, 255, 0) 70%)',
        ].join(', '),
      }}
    />
  );
}
