import { contentDisposition } from './content-disposition.util';

describe('contentDisposition', () => {
  it('quotes a plain name and repeats it encoded', () => {
    expect(contentDisposition('attachment', 'report.pdf')).toBe(
      `attachment; filename="report.pdf"; filename*=UTF-8''report.pdf`,
    );
  });

  it('keeps spaces and commas, which broke the unquoted header', () => {
    expect(contentDisposition('inline', 'EB 75, AMS-III.pdf')).toBe(
      `inline; filename="EB 75, AMS-III.pdf"; filename*=UTF-8''EB%2075%2C%20AMS-III.pdf`,
    );
  });

  it('replaces quotes, backslashes and non-ASCII in the plain name only', () => {
    expect(contentDisposition('attachment', 'año "final"\\v1.pdf')).toBe(
      `attachment; filename="a_o _final__v1.pdf"; filename*=UTF-8''a%C3%B1o%20%22final%22%5Cv1.pdf`,
    );
  });

  it('never lets a line break into the header', () => {
    expect(contentDisposition('attachment', 'a\r\nSet-Cookie: x')).not.toMatch(/[\r\n]/);
  });

  it('falls back to a default name', () => {
    expect(contentDisposition('attachment', null)).toBe(
      `attachment; filename="download"; filename*=UTF-8''download`,
    );
  });
});
