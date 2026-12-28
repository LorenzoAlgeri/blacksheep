/**
 * Pass button for people who joined the list from the newsletter link. Offered
 * on the spot for the same reason as in RegistrationSuccessDialog: an email can
 * take minutes, end up in spam, or be needed where there is no signal.
 */
export function PassDownload({ href }: { href: string }) {
  return (
    <div className="mt-6 w-full max-w-xs">
      <a
        href={href}
        className="flex min-h-[44px] items-center justify-center rounded-md bg-bs-cream px-6 py-3 font-[family-name:var(--font-brand)] text-xs uppercase tracking-[0.15em] text-[#0a0a0a] transition-opacity hover:opacity-90"
      >
        Scarica il pass
      </a>
      <p className="mt-2 text-center font-body text-[11px] text-bs-cream/45">
        Salvalo sul telefono: la rete in zona non &egrave; sempre buona.
      </p>
    </div>
  );
}
