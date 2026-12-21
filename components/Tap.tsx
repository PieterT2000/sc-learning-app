/** "Tap" on a touchscreen, "Click" with a mouse. */
export function Tap({ lower }: { lower?: boolean }) {
  return (
    <>
      <span className="mouse:hidden">{lower ? 'tap' : 'Tap'}</span>
      <span className="hidden mouse:inline">{lower ? 'click' : 'Click'}</span>
    </>
  );
}
