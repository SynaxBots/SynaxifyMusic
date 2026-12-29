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
        backgroundColor: '#e2ece8',
        backgroundImage: [
          'radial-gradient(64% 60% at 8% 4%, rgba(190, 214, 206, 0.72) 0%, rgba(190, 214, 206, 0) 68%)',
          'radial-gradient(56% 54% at 94% 10%, rgba(202, 222, 216, 0.75) 0%, rgba(202, 222, 216, 0) 66%)',
          'radial-gradient(66% 58% at 50% 100%, rgba(176, 204, 196, 0.65) 0%, rgba(176, 204, 196, 0) 70%)',
          'radial-gradient(48% 44% at 50% 38%, rgba(246, 251, 249, 0.85) 0%, rgba(246, 251, 249, 0) 72%)',
        ].join(', '),
      }}
    />
  );
}
