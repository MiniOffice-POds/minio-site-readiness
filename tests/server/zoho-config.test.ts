import { describe, it, expect } from 'vitest';
import { testModeAllows } from '../../src/server/zoho-config';

describe('testModeAllows', () => {
  it.each(['x@evilminioffice.co', 'a@minioffice.co.evil.com', 'a@sub.minioffice.co'])(
    'does not allow the look-alike address %s in test mode', (email) => {
      expect(testModeAllows({}, email)).toBe(false);
    },
  );

  it('allows @minioffice.co in any letter case', () => {
    expect(testModeAllows({}, 'A@MINIOFFICE.CO')).toBe(true);
  });
});
