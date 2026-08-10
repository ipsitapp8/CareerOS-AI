import { describe, it, expect } from 'vitest';
import { basename, join, isAbsolute } from 'path';
import {
  sanitizeFileName,
  resolveStoredPath,
  uploadsDir,
  createDocumentSchema,
  ALLOWED_UPLOAD_EXTENSIONS,
  MAX_UPLOAD_BYTES,
} from './document';

describe('sanitizeFileName', () => {
  it('leaves an ordinary file name alone', () => {
    expect(sanitizeFileName('Resume 2026.pdf')).toBe('Resume 2026.pdf');
  });

  it('strips POSIX path traversal', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
  });

  it('strips Windows path traversal', () => {
    expect(sanitizeFileName('..\\..\\Windows\\System32\\config.sys')).toBe('config.sys');
  });

  it('drops an absolute path prefix', () => {
    expect(sanitizeFileName('/var/www/secret.pdf')).toBe('secret.pdf');
    expect(sanitizeFileName('C:\\Users\\me\\secret.pdf')).toBe('secret.pdf');
  });

  it('removes CR and LF so the name cannot inject a response header', () => {
    const injected = sanitizeFileName('a.pdf\r\nSet-Cookie: session=stolen');

    expect(injected).not.toContain('\r');
    expect(injected).not.toContain('\n');
  });

  it('removes double quotes that would close the Content-Disposition filename', () => {
    const name = sanitizeFileName('evil".pdf');

    expect(name).not.toContain('"');
  });

  it('removes other control characters', () => {
    expect(sanitizeFileName('a\u0000b\u001fc\u007f.pdf')).toBe('abc.pdf');
  });

  it('truncates an absurdly long name to the column limit', () => {
    expect(sanitizeFileName(`${'a'.repeat(500)}.pdf`)).toHaveLength(255);
  });

  it('falls back to a placeholder when nothing usable remains', () => {
    expect(sanitizeFileName('')).toBe('document');
    expect(sanitizeFileName('   ')).toBe('document');
    expect(sanitizeFileName('///')).toBe('document');
  });

  it('preserves non-ASCII characters, which are legal in file names', () => {
    expect(sanitizeFileName('履歴書.pdf')).toBe('履歴書.pdf');
  });
});

describe('resolveStoredPath', () => {
  it('resolves a stored file name inside the uploads directory', () => {
    const resolved = resolveStoredPath('abc-123.pdf');

    expect(resolved).toBe(join(uploadsDir(), 'abc-123.pdf'));
    expect(isAbsolute(resolved)).toBe(true);
  });

  it('cannot be walked out of the uploads directory', () => {
    for (const attack of [
      '../../../etc/passwd',
      '..\\..\\..\\Windows\\win.ini',
      '/etc/shadow',
      'C:\\Windows\\win.ini',
    ]) {
      expect(resolveStoredPath(attack).startsWith(uploadsDir())).toBe(true);
    }
  });

  it('still resolves rows written by older builds that stored an absolute path', () => {
    const legacy = join(uploadsDir(), 'legacy-file.pdf');

    expect(resolveStoredPath(legacy)).toBe(legacy);
  });

  it('only ever uses the basename of the stored value', () => {
    expect(basename(resolveStoredPath('nested/dir/file.pdf'))).toBe('file.pdf');
  });
});

describe('createDocumentSchema', () => {
  it('defaults the category to "other"', () => {
    const parsed = createDocumentSchema.parse({ title: 'My CV' });

    expect(parsed.category).toBe('other');
  });

  it('trims the title', () => {
    expect(createDocumentSchema.parse({ title: '  Offer  ' }).title).toBe('Offer');
  });

  it('rejects an empty or whitespace-only title', () => {
    expect(createDocumentSchema.safeParse({ title: '' }).success).toBe(false);
    expect(createDocumentSchema.safeParse({ title: '   ' }).success).toBe(false);
  });

  it('rejects a title longer than the column allows', () => {
    expect(createDocumentSchema.safeParse({ title: 'a'.repeat(256) }).success).toBe(false);
  });

  it('rejects an unknown category', () => {
    expect(
      createDocumentSchema.safeParse({ title: 'CV', category: 'malware' }).success
    ).toBe(false);
  });
});

describe('upload constraints', () => {
  it('caps uploads at 10MB', () => {
    expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
  });

  it('does not accept executable or script extensions', () => {
    for (const dangerous of ['exe', 'sh', 'js', 'html', 'svg', 'php', 'bat']) {
      expect(ALLOWED_UPLOAD_EXTENSIONS).not.toContain(dangerous);
    }
  });

  it('accepts the document and image formats the UI advertises', () => {
    for (const allowed of ['pdf', 'doc', 'docx', 'txt', 'jpg', 'jpeg', 'png']) {
      expect(ALLOWED_UPLOAD_EXTENSIONS).toContain(allowed);
    }
  });
});
