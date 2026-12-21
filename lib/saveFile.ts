/**
 * Saves a file to the device. In the iPhone home-screen app a download link does nothing, so the phone's share menu
 * opens instead, which has Save Image and Save to Files. Must be called from a tap.
 */
export async function saveFile(file: File): Promise<void> {
  if ((navigator as Navigator & { standalone?: boolean }).standalone && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  // Not straight away: Safari reads the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
