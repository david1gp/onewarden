const vaultNavFolderColumnLabelLimit = 12

export function vaultNavFolderIsWide(folder: string): boolean {
  return folder.trim().length > vaultNavFolderColumnLabelLimit
}
