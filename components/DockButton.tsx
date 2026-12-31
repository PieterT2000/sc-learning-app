/** The round buttons with a label under them, along the bottom of a session. */
export function DockButton({
  label,
  onClick,
  children,
  primary,
  disabled,
  wide,
  tip,
}: {
  label: React.ReactNode;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
  primary?: boolean;
  disabled?: boolean;
  /** Room for a two-line label. */
  wide?: boolean;
  /** Its name for the pop-ups (lib/tips.ts). */
  tip?: string;
}) {
  return (
    <button
      data-tip={tip}
      onClick={onClick}
      disabled={disabled}
      className={`flex ${wide ? 'w-[100px] leading-tight' : 'w-[70px]'} cursor-pointer flex-col items-center gap-1.5 border-0 bg-transparent text-[11px] disabled:cursor-default disabled:opacity-40 ${
        primary ? 'font-semibold text-accent' : 'text-muted'
      }`}
    >
      <span
        className={`flex items-center justify-center rounded-full ${
          primary
            ? '-mt-2.5 h-[68px] w-[68px] bg-accent text-2xl text-white'
            : 'h-12 w-12 border-[1.5px] border-line bg-white text-lg text-accent'
        }`}
      >
        {children}
      </span>
      {label}
    </button>
  );
}
