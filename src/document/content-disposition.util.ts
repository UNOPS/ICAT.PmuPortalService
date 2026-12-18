export function contentDisposition(
  type: 'attachment' | 'inline',
  fileName: string | null | undefined,
): string {
  const name = fileName || 'download';
  const asciiName = name.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encodedName = encodeURIComponent(name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `${type}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`;
}
